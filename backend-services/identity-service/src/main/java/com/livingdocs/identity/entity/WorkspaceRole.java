package com.livingdocs.identity.entity;

import com.livingdocs.identity.exception.ApiException;
import org.springframework.http.HttpStatus;

import java.util.Locale;

public enum WorkspaceRole {
    DEVELOPER,
    STAFF,
    MANAGER,
    TECH_LEAD,
    ADMIN;

    public static final String LEGACY_OWNER_ROLE = "OWNER";

    public static WorkspaceRole fromString(String rawRole) {
        if (rawRole == null || rawRole.isBlank()) {
            throw new ApiException(
                    HttpStatus.BAD_REQUEST,
                    "invalid_role",
                    "Role must be one of: DEVELOPER, STAFF, MANAGER, TECH_LEAD, ADMIN");
        }
        String normalized = rawRole.trim().toUpperCase(Locale.ROOT);
        try {
            return WorkspaceRole.valueOf(normalized);
        } catch (IllegalArgumentException ex) {
            throw new ApiException(
                    HttpStatus.BAD_REQUEST,
                    "invalid_role",
                    "Invalid role '" + rawRole + "'. Allowed roles: DEVELOPER, STAFF, MANAGER, TECH_LEAD, ADMIN");
        }
    }

    public static boolean isAdminEquivalent(String role) {
        if (role == null) {
            return false;
        }
        String normalized = role.trim().toUpperCase(Locale.ROOT);
        return ADMIN.name().equals(normalized) || LEGACY_OWNER_ROLE.equals(normalized);
    }

    public static boolean matchesAny(String memberRole, String... allowedRoles) {
        if (memberRole == null || memberRole.isBlank() || allowedRoles == null) {
            return false;
        }
        String normalized = memberRole.trim().toUpperCase(Locale.ROOT);
        for (String allowed : allowedRoles) {
            if (allowed == null) {
                continue;
            }
            String allowedNormalized = allowed.trim().toUpperCase(Locale.ROOT);
            if (normalized.equals(allowedNormalized)) {
                return true;
            }
            // Legacy workspace creators registered before KAN-116 carry role "OWNER"
            if (ADMIN.name().equals(allowedNormalized) && LEGACY_OWNER_ROLE.equals(normalized)) {
                return true;
            }
        }
        return false;
    }
}
