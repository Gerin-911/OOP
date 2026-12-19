package com.livingdocs.identity.service.github;

public record GitHubUserProfile(
        Long id,
        String login,
        String name,
        String email,
        String avatarUrl
) {
}
