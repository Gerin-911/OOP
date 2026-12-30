package com.livingdocs.identity.service;

import com.livingdocs.identity.dto.AcceptInvitationRequest;
import com.livingdocs.identity.dto.CreateWorkspaceRequest;
import com.livingdocs.identity.dto.InviteMemberRequest;
import com.livingdocs.identity.dto.UpdateMemberRoleRequest;
import com.livingdocs.identity.dto.UpdateWorkspaceRequest;
import com.livingdocs.identity.dto.WorkspaceInvitationResponse;
import com.livingdocs.identity.dto.WorkspaceMemberResponse;
import com.livingdocs.identity.dto.WorkspaceResponse;
import com.livingdocs.identity.entity.InvitationStatus;
import com.livingdocs.identity.entity.User;
import com.livingdocs.identity.entity.Workspace;
import com.livingdocs.identity.entity.WorkspaceInvitation;
import com.livingdocs.identity.entity.WorkspaceMember;
import com.livingdocs.identity.entity.WorkspaceRole;
import com.livingdocs.identity.exception.ApiException;
import com.livingdocs.identity.repository.UserRepository;
import com.livingdocs.identity.repository.WorkspaceInvitationRepository;
import com.livingdocs.identity.repository.WorkspaceMemberRepository;
import com.livingdocs.identity.repository.WorkspaceRepository;
import com.livingdocs.identity.security.AuthenticatedUser;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.security.SecureRandom;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.Base64;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;

@Service
public class WorkspaceService {

    private static final long INVITATION_EXPIRATION_DAYS = 7L;
    private static final Set<String> ADMIN_EQUIVALENT_ROLES = Set.of(
            WorkspaceRole.ADMIN.name(),
            WorkspaceRole.LEGACY_OWNER_ROLE
    );

    private final SecureRandom secureRandom = new SecureRandom();

    private final WorkspaceRepository workspaceRepository;
    private final WorkspaceMemberRepository workspaceMemberRepository;
    private final WorkspaceInvitationRepository workspaceInvitationRepository;
    private final UserRepository userRepository;
    private final TenantSchemaProvisioner tenantSchemaProvisioner;
    private final WorkspaceInvitationEmailSender invitationEmailSender;

    public WorkspaceService(
            WorkspaceRepository workspaceRepository,
            WorkspaceMemberRepository workspaceMemberRepository,
            WorkspaceInvitationRepository workspaceInvitationRepository,
            UserRepository userRepository,
            TenantSchemaProvisioner tenantSchemaProvisioner,
            WorkspaceInvitationEmailSender invitationEmailSender) {
        this.workspaceRepository = workspaceRepository;
        this.workspaceMemberRepository = workspaceMemberRepository;
        this.workspaceInvitationRepository = workspaceInvitationRepository;
        this.userRepository = userRepository;
        this.tenantSchemaProvisioner = tenantSchemaProvisioner;
        this.invitationEmailSender = invitationEmailSender;
    }

    @Transactional(readOnly = true)
    public List<WorkspaceResponse> listWorkspaces(AuthenticatedUser principal) {
        List<WorkspaceMember> memberships = workspaceMemberRepository
                .findAllByUserIdOrderByJoinedAtAsc(principal.userId());
        if (memberships.isEmpty()) {
            return List.of();
        }

        List<UUID> workspaceIds = memberships.stream()
                .map(WorkspaceMember::getWorkspaceId)
                .toList();
        Map<UUID, Workspace> workspaceMap = workspaceRepository.findAllById(workspaceIds).stream()
                .collect(Collectors.toMap(Workspace::getId, Function.identity()));

        return memberships.stream()
                .map(member -> {
                    Workspace workspace = workspaceMap.get(member.getWorkspaceId());
                    return workspace == null ? null : toWorkspaceResponse(workspace, member.getRole());
                })
                .filter(java.util.Objects::nonNull)
                .toList();
    }

    @Transactional
    public WorkspaceResponse createWorkspace(AuthenticatedUser principal, CreateWorkspaceRequest request) {
        String normalizedSlug = request.slug().trim().toLowerCase(Locale.ROOT);
        if (workspaceRepository.existsBySlug(normalizedSlug)) {
            throw new ApiException(
                    HttpStatus.CONFLICT,
                    "workspace_slug_exists",
                    "A workspace with this slug already exists");
        }

        UUID workspaceId = UUID.randomUUID();
        String tenantSchema = Workspace.buildTenantSchemaName(workspaceId);

        Workspace workspace = new Workspace();
        workspace.setId(workspaceId);
        workspace.setName(request.name().trim());
        workspace.setSlug(normalizedSlug);
        workspace.setOwnerId(principal.userId());
        workspace.setPlanTier("FREE");
        workspace.setMonthlyTokenQuota(100_000L);
        workspace.setTokensUsed(0L);
        workspace.setTenantSchema(tenantSchema);
        workspace = workspaceRepository.save(workspace);

        tenantSchemaProvisioner.provisionSchema(tenantSchema);

        WorkspaceMember creatorMember = new WorkspaceMember();
        creatorMember.setWorkspaceId(workspace.getId());
        creatorMember.setUserId(principal.userId());
        creatorMember.setRole(WorkspaceRole.ADMIN.name());
        creatorMember = workspaceMemberRepository.save(creatorMember);

        return toWorkspaceResponse(workspace, creatorMember.getRole());
    }

    @Transactional(readOnly = true)
    public WorkspaceResponse getWorkspace(AuthenticatedUser principal, UUID workspaceId) {
        Workspace workspace = findWorkspaceOrThrow(workspaceId);
        WorkspaceMember member = workspaceMemberRepository
                .findByWorkspaceIdAndUserId(workspaceId, principal.userId())
                .orElseThrow(() -> new ApiException(
                        HttpStatus.FORBIDDEN,
                        "forbidden",
                        "You are not a member of this workspace"));
        return toWorkspaceResponse(workspace, member.getRole());
    }

    @Transactional
    public WorkspaceResponse updateWorkspace(
            AuthenticatedUser principal,
            UUID workspaceId,
            UpdateWorkspaceRequest request) {
        Workspace workspace = findWorkspaceOrThrow(workspaceId);

        boolean updated = false;
        if (request.name() != null) {
            String trimmedName = request.name().trim();
            if (trimmedName.isEmpty()) {
                throw new ApiException(
                        HttpStatus.BAD_REQUEST,
                        "invalid_workspace_name",
                        "Workspace name must not be blank");
            }
            workspace.setName(trimmedName);
            updated = true;
        }

        if (request.slug() != null) {
            String normalizedSlug = request.slug().trim().toLowerCase(Locale.ROOT);
            if (!normalizedSlug.equals(workspace.getSlug())
                    && workspaceRepository.existsBySlug(normalizedSlug)) {
                throw new ApiException(
                        HttpStatus.CONFLICT,
                        "workspace_slug_exists",
                        "A workspace with this slug already exists");
            }
            workspace.setSlug(normalizedSlug);
            updated = true;
        }

        if (!updated) {
            throw new ApiException(
                    HttpStatus.BAD_REQUEST,
                    "empty_update",
                    "At least one field (name or slug) must be provided");
        }

        workspace = workspaceRepository.save(workspace);
        String callerRole = workspaceMemberRepository
                .findByWorkspaceIdAndUserId(workspaceId, principal.userId())
                .map(WorkspaceMember::getRole)
                .orElse(WorkspaceRole.ADMIN.name());
        return toWorkspaceResponse(workspace, callerRole);
    }

    @Transactional
    public void deleteWorkspace(UUID workspaceId) {
        Workspace workspace = findWorkspaceOrThrow(workspaceId);
        workspaceRepository.delete(workspace);
    }

    @Transactional(readOnly = true)
    public List<WorkspaceMemberResponse> listMembers(UUID workspaceId) {
        findWorkspaceOrThrow(workspaceId);
        List<WorkspaceMember> members = workspaceMemberRepository
                .findAllByWorkspaceIdOrderByJoinedAtAsc(workspaceId);
        if (members.isEmpty()) {
            return List.of();
        }

        List<UUID> userIds = members.stream().map(WorkspaceMember::getUserId).toList();
        Map<UUID, User> usersById = userRepository.findAllById(userIds).stream()
                .collect(Collectors.toMap(User::getId, Function.identity()));

        return members.stream()
                .map(member -> toMemberResponse(member, usersById.get(member.getUserId())))
                .toList();
    }

    @Transactional
    public WorkspaceInvitationResponse inviteMember(
            AuthenticatedUser principal,
            UUID workspaceId,
            InviteMemberRequest request) {
        Workspace workspace = findWorkspaceOrThrow(workspaceId);
        WorkspaceRole targetRole = WorkspaceRole.fromString(request.role());
        String normalizedEmail = request.email().trim().toLowerCase(Locale.ROOT);

        Optional<User> existingUser = userRepository.findByEmailIgnoreCase(normalizedEmail);
        if (existingUser.isPresent()
                && workspaceMemberRepository.existsByWorkspaceIdAndUserId(workspaceId, existingUser.get().getId())) {
            throw new ApiException(
                    HttpStatus.CONFLICT,
                    "already_member",
                    "User is already a member of this workspace");
        }

        Instant now = Instant.now();
        Optional<WorkspaceInvitation> existingPending = workspaceInvitationRepository
                .findFirstByWorkspaceIdAndEmailIgnoreCaseAndStatusOrderByCreatedAtDesc(
                        workspaceId,
                        normalizedEmail,
                        InvitationStatus.PENDING);
        if (existingPending.isPresent()) {
            WorkspaceInvitation pending = existingPending.get();
            if (!pending.isExpired(now)) {
                throw new ApiException(
                        HttpStatus.CONFLICT,
                        "invitation_already_pending",
                        "A pending invitation already exists for this email");
            }
            pending.setStatus(InvitationStatus.EXPIRED);
            workspaceInvitationRepository.save(pending);
        }

        WorkspaceInvitation invitation = new WorkspaceInvitation();
        invitation.setWorkspaceId(workspaceId);
        invitation.setEmail(normalizedEmail);
        invitation.setRole(targetRole.name());
        invitation.setInvitedBy(principal.userId());
        invitation.setToken(generateInviteToken());
        invitation.setStatus(InvitationStatus.PENDING);
        invitation.setExpiresAt(now.plus(INVITATION_EXPIRATION_DAYS, ChronoUnit.DAYS));
        invitation = workspaceInvitationRepository.save(invitation);

        String inviterName = userRepository.findById(principal.userId())
                .map(User::getFullName)
                .orElse("Workspace Admin");
        invitationEmailSender.sendInvitation(workspace, invitation, inviterName);

        return toInvitationResponse(invitation);
    }

    @Transactional(readOnly = true)
    public List<WorkspaceInvitationResponse> listInvitations(UUID workspaceId) {
        findWorkspaceOrThrow(workspaceId);
        return workspaceInvitationRepository.findAllByWorkspaceIdOrderByCreatedAtDesc(workspaceId).stream()
                .map(this::toInvitationResponse)
                .toList();
    }

    @Transactional
    public void revokeInvitation(UUID workspaceId, UUID invitationId) {
        findWorkspaceOrThrow(workspaceId);
        WorkspaceInvitation invitation = workspaceInvitationRepository
                .findByIdAndWorkspaceId(invitationId, workspaceId)
                .orElseThrow(() -> new ApiException(
                        HttpStatus.NOT_FOUND,
                        "invitation_not_found",
                        "Invitation not found"));
        if (invitation.getStatus() != InvitationStatus.PENDING) {
            throw new ApiException(
                    HttpStatus.CONFLICT,
                    "invitation_not_pending",
                    "Only pending invitations can be revoked");
        }
        invitation.setStatus(InvitationStatus.REVOKED);
        workspaceInvitationRepository.save(invitation);
    }

    @Transactional(readOnly = true)
    public List<WorkspaceInvitationResponse> listPendingInvitationsForCurrentUser(AuthenticatedUser principal) {
        User currentUser = findUserOrThrow(principal.userId());
        Instant now = Instant.now();
        return workspaceInvitationRepository
                .findAllByEmailIgnoreCaseAndStatusOrderByCreatedAtDesc(
                        currentUser.getEmail(),
                        InvitationStatus.PENDING)
                .stream()
                .filter(inv -> !inv.isExpired(now))
                .map(this::toInvitationResponse)
                .toList();
    }

    @Transactional
    public WorkspaceMemberResponse acceptInvitation(
            AuthenticatedUser principal,
            AcceptInvitationRequest request) {
        String rawToken = request.token().trim();
        WorkspaceInvitation invitation = workspaceInvitationRepository.findByToken(rawToken)
                .orElseThrow(() -> new ApiException(
                        HttpStatus.NOT_FOUND,
                        "invitation_not_found",
                        "Invitation token not found"));

        if (invitation.getStatus() != InvitationStatus.PENDING) {
            throw new ApiException(
                    HttpStatus.CONFLICT,
                    "invitation_not_pending",
                    "Invitation is no longer pending");
        }

        Instant now = Instant.now();
        if (invitation.isExpired(now)) {
            invitation.setStatus(InvitationStatus.EXPIRED);
            workspaceInvitationRepository.save(invitation);
            throw new ApiException(
                    HttpStatus.GONE,
                    "invitation_expired",
                    "Invitation has expired");
        }

        User user = findUserOrThrow(principal.userId());
        if (!user.getEmail().equalsIgnoreCase(invitation.getEmail())) {
            throw new ApiException(
                    HttpStatus.FORBIDDEN,
                    "invitation_email_mismatch",
                    "This invitation was sent to a different email address");
        }

        findWorkspaceOrThrow(invitation.getWorkspaceId());

        if (workspaceMemberRepository.existsByWorkspaceIdAndUserId(invitation.getWorkspaceId(), user.getId())) {
            throw new ApiException(
                    HttpStatus.CONFLICT,
                    "already_member",
                    "You are already a member of this workspace");
        }

        WorkspaceMember member = new WorkspaceMember();
        member.setWorkspaceId(invitation.getWorkspaceId());
        member.setUserId(user.getId());
        member.setRole(WorkspaceRole.fromString(invitation.getRole()).name());
        member = workspaceMemberRepository.save(member);

        invitation.setStatus(InvitationStatus.ACCEPTED);
        invitation.setAcceptedAt(now);
        workspaceInvitationRepository.save(invitation);

        return toMemberResponse(member, user);
    }

    @Transactional
    public WorkspaceMemberResponse updateMemberRole(
            UUID workspaceId,
            UUID targetUserId,
            UpdateMemberRoleRequest request) {
        findWorkspaceOrThrow(workspaceId);
        WorkspaceRole newRole = WorkspaceRole.fromString(request.role());

        WorkspaceMember member = workspaceMemberRepository
                .findByWorkspaceIdAndUserId(workspaceId, targetUserId)
                .orElseThrow(() -> new ApiException(
                        HttpStatus.NOT_FOUND,
                        "member_not_found",
                        "Workspace member not found"));

        if (WorkspaceRole.isAdminEquivalent(member.getRole()) && newRole != WorkspaceRole.ADMIN) {
            long adminCount = workspaceMemberRepository.countByWorkspaceIdAndRoleIn(
                    workspaceId,
                    ADMIN_EQUIVALENT_ROLES);
            if (adminCount <= 1) {
                throw new ApiException(
                        HttpStatus.CONFLICT,
                        "last_admin_cannot_be_demoted",
                        "Cannot demote the last workspace administrator");
            }
        }

        if (request.delegatedToUserId() != null) {
            if (request.delegatedToUserId().equals(targetUserId)) {
                throw new ApiException(
                        HttpStatus.BAD_REQUEST,
                        "self_delegation_not_allowed",
                        "A member cannot delegate approval to themselves");
            }
            if (!workspaceMemberRepository.existsByWorkspaceIdAndUserId(
                    workspaceId,
                    request.delegatedToUserId())) {
                throw new ApiException(
                        HttpStatus.BAD_REQUEST,
                        "delegate_not_member",
                        "Delegated user must be a member of the workspace");
            }
            member.setDelegatedToUserId(request.delegatedToUserId());
        }

        member.setRole(newRole.name());
        member = workspaceMemberRepository.save(member);
        User user = userRepository.findById(targetUserId).orElse(null);
        return toMemberResponse(member, user);
    }

    @Transactional
    public void removeMember(UUID workspaceId, UUID targetUserId) {
        findWorkspaceOrThrow(workspaceId);
        WorkspaceMember member = workspaceMemberRepository
                .findByWorkspaceIdAndUserId(workspaceId, targetUserId)
                .orElseThrow(() -> new ApiException(
                        HttpStatus.NOT_FOUND,
                        "member_not_found",
                        "Workspace member not found"));

        if (WorkspaceRole.isAdminEquivalent(member.getRole())) {
            long adminCount = workspaceMemberRepository.countByWorkspaceIdAndRoleIn(
                    workspaceId,
                    ADMIN_EQUIVALENT_ROLES);
            if (adminCount <= 1) {
                throw new ApiException(
                        HttpStatus.CONFLICT,
                        "last_admin_cannot_be_removed",
                        "Cannot remove the last workspace administrator");
            }
        }

        workspaceMemberRepository.delete(member);
    }

    private Workspace findWorkspaceOrThrow(UUID workspaceId) {
        return workspaceRepository.findById(workspaceId)
                .orElseThrow(() -> new ApiException(
                        HttpStatus.NOT_FOUND,
                        "workspace_not_found",
                        "Workspace not found"));
    }

    private User findUserOrThrow(UUID userId) {
        return userRepository.findById(userId)
                .orElseThrow(() -> new ApiException(
                        HttpStatus.NOT_FOUND,
                        "user_not_found",
                        "User not found"));
    }

    private String generateInviteToken() {
        byte[] bytes = new byte[32];
        secureRandom.nextBytes(bytes);
        return Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
    }

    private WorkspaceResponse toWorkspaceResponse(Workspace workspace, String role) {
        return new WorkspaceResponse(
                workspace.getId(),
                workspace.getName(),
                workspace.getSlug(),
                workspace.getPlanTier(),
                role,
                workspace.getMonthlyTokenQuota(),
                workspace.getTokensUsed(),
                workspace.getOwnerId(),
                workspace.getCreatedAt(),
                workspace.getUpdatedAt());
    }

    private WorkspaceMemberResponse toMemberResponse(WorkspaceMember member, User user) {
        return new WorkspaceMemberResponse(
                member.getUserId(),
                user != null ? user.getFullName() : "",
                user != null ? user.getEmail() : "",
                member.getRole(),
                member.getDelegatedToUserId(),
                member.getJoinedAt());
    }

    private WorkspaceInvitationResponse toInvitationResponse(WorkspaceInvitation invitation) {
        return new WorkspaceInvitationResponse(
                invitation.getId(),
                invitation.getWorkspaceId(),
                invitation.getEmail(),
                invitation.getRole(),
                invitation.getStatus(),
                invitation.getInvitedBy(),
                invitation.getToken(),
                invitation.getExpiresAt(),
                invitation.getAcceptedAt(),
                invitation.getCreatedAt());
    }
}
