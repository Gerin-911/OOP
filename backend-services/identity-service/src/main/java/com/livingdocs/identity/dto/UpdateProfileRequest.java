package com.livingdocs.identity.dto;

import jakarta.validation.constraints.Size;

import java.util.Map;

public record UpdateProfileRequest(
        @Size(min = 1, max = 255, message = "Full name must be between 1 and 255 characters")
        String fullName,

        @Size(max = 2048, message = "Avatar URL is too long")
        String avatarUrl,

        Map<String, Object> notificationPreferences
) {
}
