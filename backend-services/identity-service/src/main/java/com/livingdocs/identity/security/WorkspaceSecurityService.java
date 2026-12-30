package com.livingdocs.identity.security;

import com.livingdocs.identity.entity.WorkspaceMember;
import com.livingdocs.identity.entity.WorkspaceRole;
import com.livingdocs.identity.exception.ApiException;
import com.livingdocs.identity.repository.WorkspaceMemberRepository;
import com.livingdocs.identity.repository.WorkspaceRepository;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Component;

import java.util.Optional;
import java.util.UUID;

@Component("workspaceSecurity")
public class WorkspaceSecurityService {

    private final WorkspaceRepository workspaceRepository;
    private final WorkspaceMemberRepository workspaceMemberRepository;

    public WorkspaceSecurityService(
            WorkspaceRepository workspaceRepository,
            WorkspaceMemberRepository workspaceMemberRepository) {
        this.workspaceRepository = workspaceRepository;
        this.workspaceMemberRepository = workspaceMemberRepository;
    }

    public boolean isMember(UUID workspaceId, Authentication authentication) {
        AuthenticatedUser principal = extractPrincipal(authentication);
        if (principal == null || workspaceId == null) {
            return false;
        }
        ensureWorkspaceExists(workspaceId);
        return workspaceMemberRepository.existsByWorkspaceIdAndUserId(workspaceId, principal.userId());
    }

    public boolean hasRole(UUID workspaceId, Authentication authentication, String... allowedRoles) {
        AuthenticatedUser principal = extractPrincipal(authentication);
        if (principal == null || workspaceId == null) {
            return false;
        }
        ensureWorkspaceExists(workspaceId);
        Optional<WorkspaceMember> membership = workspaceMemberRepository
                .findByWorkspaceIdAndUserId(workspaceId, principal.userId());
        return membership
                .map(member -> WorkspaceRole.matchesAny(member.getRole(), allowedRoles))
                .orElse(false);
    }

    private void ensureWorkspaceExists(UUID workspaceId) {
        if (!workspaceRepository.existsById(workspaceId)) {
            throw new ApiException(
                    HttpStatus.NOT_FOUND,
                    "workspace_not_found",
                    "Workspace not found");
        }
    }

    private AuthenticatedUser extractPrincipal(Authentication authentication) {
        if (authentication == null || !authentication.isAuthenticated()) {
            return null;
        }
        Object principal = authentication.getPrincipal();
        if (principal instanceof AuthenticatedUser authenticatedUser) {
            return authenticatedUser;
        }
        return null;
    }
}
