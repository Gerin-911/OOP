package com.livingdocs.identity.dto;

import jakarta.validation.constraints.NotBlank;

import java.util.UUID;

public record UpdateMemberRoleRequest(
        @NotBlank(message = "Role is required")
        String role,

        UUID delegatedToUserId
) {
}
