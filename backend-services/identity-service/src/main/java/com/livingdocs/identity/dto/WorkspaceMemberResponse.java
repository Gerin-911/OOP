package com.livingdocs.identity.dto;

import java.time.Instant;
import java.util.UUID;

public record WorkspaceMemberResponse(
        UUID userId,
        String fullName,
        String email,
        String role,
        UUID delegatedToUserId,
        Instant joinedAt
) {
}
