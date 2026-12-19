package com.livingdocs.identity.security;

import java.util.UUID;

public record AuthenticatedUser(
        UUID userId,
        UUID workspaceId,
        String role,
        String jti
) {
    public static final String REQUEST_ATTRIBUTE = "livingdocs.authenticatedUser";
}
