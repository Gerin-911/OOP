package com.livingdocs.identity.service.github;

public interface GitHubOAuthClient {
    String exchangeCodeForAccessToken(String code, String redirectUri);
    GitHubUserProfile fetchUserProfile(String accessToken);
}
