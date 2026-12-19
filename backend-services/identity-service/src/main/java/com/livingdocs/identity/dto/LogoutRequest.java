package com.livingdocs.identity.dto;

public record LogoutRequest(
        String refreshToken
) {
}
