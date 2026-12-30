package com.livingdocs.identity.repository;

import com.livingdocs.identity.entity.WorkspaceMember;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface WorkspaceMemberRepository extends JpaRepository<WorkspaceMember, UUID> {
    Optional<WorkspaceMember> findFirstByUserIdOrderByJoinedAtAsc(UUID userId);
    Optional<WorkspaceMember> findByWorkspaceIdAndUserId(UUID workspaceId, UUID userId);
    List<WorkspaceMember> findAllByUserIdOrderByJoinedAtAsc(UUID userId);
    List<WorkspaceMember> findAllByWorkspaceIdOrderByJoinedAtAsc(UUID workspaceId);
    boolean existsByWorkspaceIdAndUserId(UUID workspaceId, UUID userId);
    long countByWorkspaceIdAndRoleIn(UUID workspaceId, Collection<String> roles);
}
