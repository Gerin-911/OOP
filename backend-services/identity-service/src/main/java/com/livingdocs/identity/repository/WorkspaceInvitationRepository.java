package com.livingdocs.identity.repository;

import com.livingdocs.identity.entity.InvitationStatus;
import com.livingdocs.identity.entity.WorkspaceInvitation;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface WorkspaceInvitationRepository extends JpaRepository<WorkspaceInvitation, UUID> {
    Optional<WorkspaceInvitation> findByToken(String token);
    Optional<WorkspaceInvitation> findByIdAndWorkspaceId(UUID id, UUID workspaceId);
    Optional<WorkspaceInvitation> findFirstByWorkspaceIdAndEmailIgnoreCaseAndStatusOrderByCreatedAtDesc(
            UUID workspaceId,
            String email,
            InvitationStatus status);
    List<WorkspaceInvitation> findAllByWorkspaceIdOrderByCreatedAtDesc(UUID workspaceId);
    List<WorkspaceInvitation> findAllByEmailIgnoreCaseAndStatusOrderByCreatedAtDesc(
            String email,
            InvitationStatus status);
}
