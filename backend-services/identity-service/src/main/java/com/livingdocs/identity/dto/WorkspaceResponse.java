package com.livingdocs.identity.dto;

import java.time.Instant;
import java.util.UUID;

public record WorkspaceResponse(
        UUID id,
        String name,
        String slug,
        String planTier,
        String role,
        long monthlyTokenQuota,
        long tokensUsed,
        UUID ownerId,
        Instant createdAt,
        Instant updatedAt
) {
}
