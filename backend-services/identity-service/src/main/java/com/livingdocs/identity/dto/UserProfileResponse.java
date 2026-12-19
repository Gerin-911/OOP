package com.livingdocs.identity.dto;

import java.util.Map;
import java.util.UUID;

public record UserProfileResponse(
        UUID id,
        String email,
        String fullName,
        String avatarUrl,
        String githubUsername,
        Map<String, Object> notificationPreferences,
        String expoPushToken,
        UUID workspaceId,
        String role
) {
}
