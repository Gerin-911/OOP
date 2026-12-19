package com.livingdocs.identity.dto;

import jakarta.validation.constraints.NotBlank;

public record GitHubCallbackRequest(
        @NotBlank(message = "GitHub authorization code is required")
        String code,
        String redirectUri
) {
}
