package com.livingdocs.identity.dto;

import com.livingdocs.identity.entity.InvitationStatus;

import java.time.Instant;
import java.util.UUID;

public record WorkspaceInvitationResponse(
        UUID id,
        UUID workspaceId,
        String email,
        String role,
        InvitationStatus status,
        UUID invitedBy,
        String token,
        Instant expiresAt,
        Instant acceptedAt,
        Instant createdAt
) {
}
