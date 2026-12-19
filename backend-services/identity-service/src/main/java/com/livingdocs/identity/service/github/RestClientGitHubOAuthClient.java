package com.livingdocs.identity.service.github;

import com.fasterxml.jackson.annotation.JsonProperty;
import com.livingdocs.identity.config.GitHubProperties;
import com.livingdocs.identity.exception.ApiException;
import org.springframework.core.ParameterizedTypeReference;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

@Service
public class RestClientGitHubOAuthClient implements GitHubOAuthClient {

    private final GitHubProperties properties;
    private final RestClient restClient;

    public RestClientGitHubOAuthClient(
            GitHubProperties properties,
            RestClient.Builder restClientBuilder) {
        this.properties = properties;
        this.restClient = restClientBuilder.build();
    }

    @Override
    public String exchangeCodeForAccessToken(String code, String redirectUri) {
        String clientId = properties.getClientId();
        String clientSecret = properties.getClientSecret();
        if (isBlank(clientId) || isBlank(clientSecret)) {
            throw new ApiException(
                    HttpStatus.SERVICE_UNAVAILABLE,
                    "github_oauth_not_configured",
                    "GitHub OAuth credentials are not configured");
        }

        Map<String, String> payload = new LinkedHashMap<>();
        payload.put("client_id", clientId);
        payload.put("client_secret", clientSecret);
        payload.put("code", code);
        if (!isBlank(redirectUri)) {
            payload.put("redirect_uri", redirectUri.trim());
        }

        try {
            GitHubTokenResponse response = restClient.post()
                    .uri(properties.getOauth().getTokenUrl())
                    .accept(MediaType.APPLICATION_JSON)
                    .contentType(MediaType.APPLICATION_JSON)
                    .body(payload)
                    .retrieve()
                    .body(GitHubTokenResponse.class);

            if (response == null || isBlank(response.accessToken())) {
                String msg = response != null && !isBlank(response.errorDescription())
                        ? response.errorDescription()
                        : "Failed to exchange GitHub authorization code";
                throw new ApiException(HttpStatus.UNAUTHORIZED, "github_oauth_failed", msg);
            }
            return response.accessToken();
        } catch (ApiException ex) {
            throw ex;
        } catch (RestClientException ex) {
            throw new ApiException(
                    HttpStatus.BAD_GATEWAY,
                    "github_api_error",
                    "Unable to reach GitHub OAuth token endpoint");
        }
    }

    @Override
    public GitHubUserProfile fetchUserProfile(String accessToken) {
        String apiBase = properties.getOauth().getApiBaseUrl();
        try {
            GitHubRawUser user = restClient.get()
                    .uri(apiBase + "/user")
                    .accept(MediaType.APPLICATION_JSON)
                    .header(HttpHeaders.AUTHORIZATION, "Bearer " + accessToken)
                    .header("X-GitHub-Api-Version", "2022-11-28")
                    .retrieve()
                    .body(GitHubRawUser.class);

            if (user == null || user.id() == null) {
                throw new ApiException(
                        HttpStatus.UNAUTHORIZED,
                        "github_profile_failed",
                        "Unable to retrieve GitHub user profile");
            }

            String email = user.email();
            if (isBlank(email)) {
                email = fetchPrimaryVerifiedEmail(apiBase, accessToken);
            }
            if (isBlank(email)) {
                throw new ApiException(
                        HttpStatus.UNPROCESSABLE_ENTITY,
                        "github_email_unavailable",
                        "GitHub account does not have a verified email address");
            }

            return new GitHubUserProfile(
                    user.id(),
                    user.login(),
                    isBlank(user.name()) ? user.login() : user.name(),
                    email.trim().toLowerCase(),
                    user.avatarUrl());
        } catch (ApiException ex) {
            throw ex;
        } catch (RestClientException ex) {
            throw new ApiException(
                    HttpStatus.BAD_GATEWAY,
                    "github_api_error",
                    "Unable to reach GitHub user API");
        }
    }

    private String fetchPrimaryVerifiedEmail(String apiBase, String accessToken) {
        List<GitHubEmailEntry> emails = restClient.get()
                .uri(apiBase + "/user/emails")
                .accept(MediaType.APPLICATION_JSON)
                .header(HttpHeaders.AUTHORIZATION, "Bearer " + accessToken)
                .header("X-GitHub-Api-Version", "2022-11-28")
                .retrieve()
                .body(new ParameterizedTypeReference<>() {
                });

        if (emails == null || emails.isEmpty()) {
            return null;
        }

        return emails.stream()
                .filter(entry -> entry.primary() && entry.verified() && !isBlank(entry.email()))
                .map(GitHubEmailEntry::email)
                .findFirst()
                .orElseGet(() -> emails.stream()
                        .filter(entry -> entry.verified() && !isBlank(entry.email()))
                        .map(GitHubEmailEntry::email)
                        .findFirst()
                        .orElse(null));
    }

    private boolean isBlank(String value) {
        return value == null || value.isBlank();
    }

    private record GitHubTokenResponse(
            @JsonProperty("access_token") String accessToken,
            String error,
            @JsonProperty("error_description") String errorDescription
    ) {
    }

    private record GitHubRawUser(
            Long id,
            String login,
            String name,
            String email,
            @JsonProperty("avatar_url") String avatarUrl
    ) {
    }

    private record GitHubEmailEntry(
            String email,
            boolean primary,
            boolean verified
    ) {
    }
}
