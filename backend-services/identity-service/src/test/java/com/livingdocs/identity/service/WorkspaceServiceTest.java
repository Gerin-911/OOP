package com.livingdocs.identity.service;

import com.livingdocs.identity.dto.AcceptInvitationRequest;
import com.livingdocs.identity.dto.CreateWorkspaceRequest;
import com.livingdocs.identity.dto.InviteMemberRequest;
import com.livingdocs.identity.dto.UpdateMemberRoleRequest;
import com.livingdocs.identity.dto.WorkspaceInvitationResponse;
import com.livingdocs.identity.dto.WorkspaceMemberResponse;
import com.livingdocs.identity.dto.WorkspaceResponse;
import com.livingdocs.identity.entity.InvitationStatus;
import com.livingdocs.identity.entity.User;
import com.livingdocs.identity.entity.Workspace;
import com.livingdocs.identity.entity.WorkspaceInvitation;
import com.livingdocs.identity.entity.WorkspaceMember;
import com.livingdocs.identity.exception.ApiException;
import com.livingdocs.identity.repository.UserRepository;
import com.livingdocs.identity.repository.WorkspaceInvitationRepository;
import com.livingdocs.identity.repository.WorkspaceMemberRepository;
import com.livingdocs.identity.repository.WorkspaceRepository;
import com.livingdocs.identity.security.AuthenticatedUser;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.HttpStatus;

import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class WorkspaceServiceTest {

    @Mock
    private WorkspaceRepository workspaceRepository;
    @Mock
    private WorkspaceMemberRepository workspaceMemberRepository;
    @Mock
    private WorkspaceInvitationRepository workspaceInvitationRepository;
    @Mock
    private UserRepository userRepository;
    @Mock
    private TenantSchemaProvisioner tenantSchemaProvisioner;
    @Mock
    private WorkspaceInvitationEmailSender invitationEmailSender;

    private WorkspaceService workspaceService;

    @BeforeEach
    void setUp() {
        workspaceService = new WorkspaceService(
                workspaceRepository,
                workspaceMemberRepository,
                workspaceInvitationRepository,
                userRepository,
                tenantSchemaProvisioner,
                invitationEmailSender);
    }

    @Test
    void createWorkspaceProvisionsTenantSchemaAndAssignsAdminRole() {
        UUID userId = UUID.randomUUID();
        AuthenticatedUser principal = new AuthenticatedUser(userId, UUID.randomUUID(), "ADMIN", "jti-1");

        when(workspaceRepository.existsBySlug("core-eng")).thenReturn(false);
        when(workspaceRepository.save(any(Workspace.class))).thenAnswer(inv -> inv.getArgument(0));
        when(workspaceMemberRepository.save(any(WorkspaceMember.class))).thenAnswer(inv -> {
            WorkspaceMember m = inv.getArgument(0);
            if (m.getId() == null) {
                m.setId(UUID.randomUUID());
            }
            return m;
        });

        WorkspaceResponse response = workspaceService.createWorkspace(
                principal,
                new CreateWorkspaceRequest("Core Engineering", "Core-Eng"));

        assertThat(response.name()).isEqualTo("Core Engineering");
        assertThat(response.slug()).isEqualTo("core-eng");
        assertThat(response.role()).isEqualTo("ADMIN");
        assertThat(response.planTier()).isEqualTo("FREE");
        assertThat(response.ownerId()).isEqualTo(userId);

        ArgumentCaptor<String> schemaCaptor = ArgumentCaptor.forClass(String.class);
        verify(tenantSchemaProvisioner).provisionSchema(schemaCaptor.capture());
        assertThat(schemaCaptor.getValue()).startsWith("tenant_");
    }

    @Test
    void createWorkspaceDuplicateSlugThrowsConflict() {
        AuthenticatedUser principal = new AuthenticatedUser(UUID.randomUUID(), UUID.randomUUID(), "ADMIN", "jti-1");
        when(workspaceRepository.existsBySlug("demo")).thenReturn(true);

        assertThatThrownBy(() -> workspaceService.createWorkspace(
                principal,
                new CreateWorkspaceRequest("Demo", "demo")))
                .isInstanceOf(ApiException.class)
                .extracting(ex -> ((ApiException) ex).getStatus())
                .isEqualTo(HttpStatus.CONFLICT);
    }

    @Test
    void inviteMemberAndAcceptAddsMemberWithTargetRole() {
        UUID adminId = UUID.randomUUID();
        UUID inviteeId = UUID.randomUUID();
        UUID workspaceId = UUID.randomUUID();
        AuthenticatedUser adminPrincipal = new AuthenticatedUser(adminId, workspaceId, "ADMIN", "jti-admin");
        AuthenticatedUser inviteePrincipal = new AuthenticatedUser(inviteeId, UUID.randomUUID(), "OWNER", "jti-inv");

        Workspace workspace = new Workspace();
        workspace.setId(workspaceId);
        workspace.setName("Platform");
        workspace.setSlug("platform");
        workspace.setOwnerId(adminId);

        User inviter = new User();
        inviter.setId(adminId);
        inviter.setFullName("Admin User");
        inviter.setEmail("admin@livingdocs.dev");

        User invitee = new User();
        invitee.setId(inviteeId);
        invitee.setFullName("Tech Lead");
        invitee.setEmail("lead@livingdocs.dev");

        when(workspaceRepository.findById(workspaceId)).thenReturn(Optional.of(workspace));
        when(userRepository.findByEmailIgnoreCase("lead@livingdocs.dev")).thenReturn(Optional.of(invitee));
        when(workspaceMemberRepository.existsByWorkspaceIdAndUserId(workspaceId, inviteeId)).thenReturn(false);
        when(workspaceInvitationRepository.findFirstByWorkspaceIdAndEmailIgnoreCaseAndStatusOrderByCreatedAtDesc(
                workspaceId, "lead@livingdocs.dev", InvitationStatus.PENDING))
                .thenReturn(Optional.empty());
        when(workspaceInvitationRepository.save(any(WorkspaceInvitation.class))).thenAnswer(inv -> {
            WorkspaceInvitation item = inv.getArgument(0);
            if (item.getId() == null) {
                item.setId(UUID.randomUUID());
            }
            return item;
        });
        when(userRepository.findById(adminId)).thenReturn(Optional.of(inviter));

        WorkspaceInvitationResponse invitation = workspaceService.inviteMember(
                adminPrincipal,
                workspaceId,
                new InviteMemberRequest("Lead@LivingDocs.dev", "tech_lead"));

        assertThat(invitation.role()).isEqualTo("TECH_LEAD");
        assertThat(invitation.status()).isEqualTo(InvitationStatus.PENDING);
        verify(invitationEmailSender).sendInvitation(eq(workspace), any(WorkspaceInvitation.class), eq("Admin User"));

        WorkspaceInvitation storedInvitation = new WorkspaceInvitation();
        storedInvitation.setId(invitation.id());
        storedInvitation.setWorkspaceId(workspaceId);
        storedInvitation.setEmail("lead@livingdocs.dev");
        storedInvitation.setRole("TECH_LEAD");
        storedInvitation.setInvitedBy(adminId);
        storedInvitation.setToken(invitation.token());
        storedInvitation.setStatus(InvitationStatus.PENDING);
        storedInvitation.setExpiresAt(Instant.now().plus(7, ChronoUnit.DAYS));

        when(workspaceInvitationRepository.findByToken(invitation.token())).thenReturn(Optional.of(storedInvitation));
        when(userRepository.findById(inviteeId)).thenReturn(Optional.of(invitee));
        when(workspaceMemberRepository.save(any(WorkspaceMember.class))).thenAnswer(inv -> inv.getArgument(0));

        WorkspaceMemberResponse joined = workspaceService.acceptInvitation(
                inviteePrincipal,
                new AcceptInvitationRequest(invitation.token()));

        assertThat(joined.userId()).isEqualTo(inviteeId);
        assertThat(joined.role()).isEqualTo("TECH_LEAD");
        assertThat(storedInvitation.getStatus()).isEqualTo(InvitationStatus.ACCEPTED);
    }

    @Test
    void acceptInvitationRejectsDifferentUserEmail() {
        UUID otherUserId = UUID.randomUUID();
        AuthenticatedUser otherPrincipal = new AuthenticatedUser(otherUserId, UUID.randomUUID(), "DEVELOPER", "jti-2");

        WorkspaceInvitation stored = new WorkspaceInvitation();
        stored.setId(UUID.randomUUID());
        stored.setWorkspaceId(UUID.randomUUID());
        stored.setEmail("target@livingdocs.dev");
        stored.setRole("STAFF");
        stored.setToken("tok-123");
        stored.setStatus(InvitationStatus.PENDING);
        stored.setExpiresAt(Instant.now().plus(1, ChronoUnit.DAYS));

        User otherUser = new User();
        otherUser.setId(otherUserId);
        otherUser.setEmail("intruder@livingdocs.dev");

        when(workspaceInvitationRepository.findByToken("tok-123")).thenReturn(Optional.of(stored));
        when(userRepository.findById(otherUserId)).thenReturn(Optional.of(otherUser));

        assertThatThrownBy(() -> workspaceService.acceptInvitation(
                otherPrincipal,
                new AcceptInvitationRequest("tok-123")))
                .isInstanceOf(ApiException.class)
                .extracting(ex -> ((ApiException) ex).getStatus())
                .isEqualTo(HttpStatus.FORBIDDEN);
    }

    @Test
    void updateMemberRoleChangesRoleAndPreventsDemotingLastAdmin() {
        UUID workspaceId = UUID.randomUUID();
        UUID adminId = UUID.randomUUID();
        UUID devId = UUID.randomUUID();

        Workspace workspace = new Workspace();
        workspace.setId(workspaceId);
        when(workspaceRepository.findById(workspaceId)).thenReturn(Optional.of(workspace));

        WorkspaceMember adminMember = new WorkspaceMember();
        adminMember.setWorkspaceId(workspaceId);
        adminMember.setUserId(adminId);
        adminMember.setRole("ADMIN");

        WorkspaceMember devMember = new WorkspaceMember();
        devMember.setWorkspaceId(workspaceId);
        devMember.setUserId(devId);
        devMember.setRole("DEVELOPER");

        when(workspaceMemberRepository.findByWorkspaceIdAndUserId(workspaceId, adminId))
                .thenReturn(Optional.of(adminMember));
        when(workspaceMemberRepository.countByWorkspaceIdAndRoleIn(eq(workspaceId), eq(Set.of("ADMIN", "OWNER"))))
                .thenReturn(1L);

        assertThatThrownBy(() -> workspaceService.updateMemberRole(
                workspaceId,
                adminId,
                new UpdateMemberRoleRequest("MANAGER", null)))
                .isInstanceOf(ApiException.class)
                .extracting(ex -> ((ApiException) ex).getStatus())
                .isEqualTo(HttpStatus.CONFLICT);

        User devUser = new User();
        devUser.setId(devId);
        devUser.setFullName("Dev User");
        devUser.setEmail("dev@livingdocs.dev");

        when(workspaceMemberRepository.findByWorkspaceIdAndUserId(workspaceId, devId))
                .thenReturn(Optional.of(devMember));
        when(workspaceMemberRepository.save(any(WorkspaceMember.class))).thenAnswer(inv -> inv.getArgument(0));
        when(userRepository.findById(devId)).thenReturn(Optional.of(devUser));

        WorkspaceMemberResponse updated = workspaceService.updateMemberRole(
                workspaceId,
                devId,
                new UpdateMemberRoleRequest("STAFF", null));

        assertThat(updated.role()).isEqualTo("STAFF");
    }
}
