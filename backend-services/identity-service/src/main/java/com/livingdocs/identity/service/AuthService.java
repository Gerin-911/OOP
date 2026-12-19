package com.livingdocs.identity.service;

import com.livingdocs.identity.dto.AuthResponse;
import com.livingdocs.identity.dto.GitHubCallbackRequest;
import com.livingdocs.identity.dto.LoginRequest;
import com.livingdocs.identity.dto.LogoutRequest;
import com.livingdocs.identity.dto.RefreshTokenRequest;
import com.livingdocs.identity.dto.RegisterRequest;
import com.livingdocs.identity.dto.UserProfileResponse;
import com.livingdocs.identity.entity.RefreshToken;
import com.livingdocs.identity.entity.User;
import com.livingdocs.identity.entity.Workspace;
import com.livingdocs.identity.entity.WorkspaceMember;
import com.livingdocs.identity.exception.ApiException;
import com.livingdocs.identity.repository.RefreshTokenRepository;
import com.livingdocs.identity.repository.UserRepository;
import com.livingdocs.identity.repository.WorkspaceMemberRepository;
import com.livingdocs.identity.repository.WorkspaceRepository;
import com.livingdocs.identity.security.JwtService;
import com.livingdocs.identity.security.TokenHashUtil;
import com.livingdocs.identity.security.TokenRevocationStore;
import com.livingdocs.identity.service.github.GitHubOAuthClient;
import com.livingdocs.identity.service.github.GitHubUserProfile;
import io.jsonwebtoken.Claims;
import io.jsonwebtoken.JwtException;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.Locale;
import java.util.Optional;
import java.util.UUID;

@Service
public class AuthService {

    public static final String ROLE_OWNER = "OWNER";

    private final UserRepository userRepository;
    private final WorkspaceRepository workspaceRepository;
    private final WorkspaceMemberRepository workspaceMemberRepository;
    private final RefreshTokenRepository refreshTokenRepository;
    private final PasswordEncoder passwordEncoder;
    private final JwtService jwtService;
    private final TokenRevocationStore tokenRevocationStore;
    private final GitHubOAuthClient gitHubOAuthClient;

    public AuthService(
            UserRepository userRepository,
            WorkspaceRepository workspaceRepository,
            WorkspaceMemberRepository workspaceMemberRepository,
            RefreshTokenRepository refreshTokenRepository,
            PasswordEncoder passwordEncoder,
            JwtService jwtService,
            TokenRevocationStore tokenRevocationStore,
            GitHubOAuthClient gitHubOAuthClient) {
        this.userRepository = userRepository;
        this.workspaceRepository = workspaceRepository;
        this.workspaceMemberRepository = workspaceMemberRepository;
        this.refreshTokenRepository = refreshTokenRepository;
        this.passwordEncoder = passwordEncoder;
        this.jwtService = jwtService;
        this.tokenRevocationStore = tokenRevocationStore;
        this.gitHubOAuthClient = gitHubOAuthClient;
    }

    @Transactional
    public AuthResponse register(RegisterRequest request) {
        String normalizedEmail = request.email().trim().toLowerCase(Locale.ROOT);
        if (userRepository.existsByEmailIgnoreCase(normalizedEmail)) {
            throw new ApiException(
                    HttpStatus.CONFLICT,
                    "email_already_exists",
                    "An account with this email already exists");
        }

        User user = new User();
        user.setEmail(normalizedEmail);
        user.setPasswordHash(passwordEncoder.encode(request.password()));
        user.setFullName(request.fullName().trim());
        user = userRepository.save(user);

        WorkspaceMember membership = createDefaultWorkspace(user);
        return issueTokenPair(user, membership);
    }

    @Transactional
    public AuthResponse login(LoginRequest request) {
        String normalizedEmail = request.email().trim().toLowerCase(Locale.ROOT);
        User user = userRepository.findByEmailIgnoreCase(normalizedEmail)
                .orElseThrow(this::invalidCredentials);

        if (user.getPasswordHash() == null
                || !passwordEncoder.matches(request.password(), user.getPasswordHash())) {
            throw invalidCredentials();
        }

        WorkspaceMember membership = ensureDefaultWorkspace(user);
        return issueTokenPair(user, membership);
    }

    @Transactional
    public AuthResponse refresh(RefreshTokenRequest request) {
        String rawRefreshToken = request.refreshToken().trim();
        final Claims claims;
        try {
            claims = jwtService.parseRefreshToken(rawRefreshToken);
        } catch (JwtException | IllegalArgumentException ex) {
            throw new ApiException(
                    HttpStatus.UNAUTHORIZED,
                    "invalid_refresh_token",
                    "Invalid or expired refresh token");
        }

        String tokenHash = TokenHashUtil.sha256Hex(rawRefreshToken);
        RefreshToken stored = refreshTokenRepository.findByTokenHash(tokenHash)
                .orElseThrow(() -> new ApiException(
                        HttpStatus.UNAUTHORIZED,
                        "invalid_refresh_token",
                        "Refresh token not found"));

        Instant now = Instant.now();
        if (stored.isRevoked() || stored.isExpired(now)) {
            throw new ApiException(
                    HttpStatus.UNAUTHORIZED,
                    "invalid_refresh_token",
                    "Refresh token has been revoked or expired");
        }

        String claimUserId = claims.getSubject();
        if (!stored.getUserId().toString().equals(claimUserId)) {
            throw new ApiException(
                    HttpStatus.UNAUTHORIZED,
                    "invalid_refresh_token",
                    "Refresh token subject mismatch");
        }

        // Rotate: revoke the old refresh token before issuing a new pair
        stored.setRevokedAt(now);
        refreshTokenRepository.save(stored);

        User user = userRepository.findById(stored.getUserId())
                .orElseThrow(() -> new ApiException(
                        HttpStatus.UNAUTHORIZED,
                        "user_not_found",
                        "User account no longer exists"));

        WorkspaceMember membership = workspaceMemberRepository
                .findByWorkspaceIdAndUserId(stored.getWorkspaceId(), user.getId())
                .orElseGet(() -> ensureDefaultWorkspace(user));

        return issueTokenPair(user, membership);
    }

    @Transactional
    public void logout(LogoutRequest request, String authorizationHeader) {
        Instant now = Instant.now();

        if (request != null && request.refreshToken() != null && !request.refreshToken().isBlank()) {
            String tokenHash = TokenHashUtil.sha256Hex(request.refreshToken().trim());
            refreshTokenRepository.findByTokenHash(tokenHash).ifPresent(stored -> {
                if (!stored.isRevoked()) {
                    stored.setRevokedAt(now);
                    refreshTokenRepository.save(stored);
                }
            });
        }

        if (authorizationHeader != null && authorizationHeader.startsWith("Bearer ")) {
            String accessToken = authorizationHeader.substring(7).trim();
            if (!accessToken.isEmpty()) {
                try {
                    Claims claims = jwtService.parseAccessToken(accessToken);
                    Instant exp = claims.getExpiration() != null ? claims.getExpiration().toInstant() : null;
                    tokenRevocationStore.revokeAccessToken(claims.getId(), exp);
                } catch (JwtException | IllegalArgumentException ignored) {
                    // Logout should remain idempotent even if the access token already expired
                }
            }
        }
    }

    @Transactional
    public AuthResponse githubCallback(GitHubCallbackRequest request) {
        String githubAccessToken = gitHubOAuthClient.exchangeCodeForAccessToken(
                request.code().trim(),
                request.redirectUri());
        GitHubUserProfile profile = gitHubOAuthClient.fetchUserProfile(githubAccessToken);

        User user = upsertGitHubUser(profile);
        WorkspaceMember membership = ensureDefaultWorkspace(user);
        return issueTokenPair(user, membership);
    }

    private User upsertGitHubUser(GitHubUserProfile profile) {
        Optional<User> existingByGithub = userRepository.findByGithubId(profile.id());
        if (existingByGithub.isPresent()) {
            User user = existingByGithub.get();
            if (profile.login() != null && !profile.login().isBlank()) {
                user.setGithubUsername(profile.login());
            }
            if (profile.avatarUrl() != null && !profile.avatarUrl().isBlank()) {
                user.setAvatarUrl(profile.avatarUrl());
            }
            return userRepository.save(user);
        }

        String normalizedEmail = profile.email().trim().toLowerCase(Locale.ROOT);
        Optional<User> existingByEmail = userRepository.findByEmailIgnoreCase(normalizedEmail);
        if (existingByEmail.isPresent()) {
            User user = existingByEmail.get();
            user.setGithubId(profile.id());
            user.setGithubUsername(profile.login());
            if ((user.getAvatarUrl() == null || user.getAvatarUrl().isBlank())
                    && profile.avatarUrl() != null) {
                user.setAvatarUrl(profile.avatarUrl());
            }
            return userRepository.save(user);
        }

        User newUser = new User();
        newUser.setEmail(normalizedEmail);
        newUser.setPasswordHash(null);
        newUser.setFullName(profile.name() != null && !profile.name().isBlank()
                ? profile.name().trim()
                : normalizedEmail);
        newUser.setAvatarUrl(profile.avatarUrl());
        newUser.setGithubId(profile.id());
        newUser.setGithubUsername(profile.login());
        return userRepository.save(newUser);
    }

    private WorkspaceMember ensureDefaultWorkspace(User user) {
        return workspaceMemberRepository.findFirstByUserIdOrderByJoinedAtAsc(user.getId())
                .orElseGet(() -> createDefaultWorkspace(user));
    }

    private WorkspaceMember createDefaultWorkspace(User user) {
        String baseName = user.getFullName() != null && !user.getFullName().isBlank()
                ? user.getFullName().trim()
                : "Personal";
        if (baseName.length() > 180) {
            baseName = baseName.substring(0, 180);
        }

        Workspace workspace = new Workspace();
        workspace.setName(baseName + "'s Workspace");
        workspace.setSlug(buildUniqueSlug(baseName));
        workspace.setOwnerId(user.getId());
        workspace = workspaceRepository.save(workspace);

        WorkspaceMember member = new WorkspaceMember();
        member.setWorkspaceId(workspace.getId());
        member.setUserId(user.getId());
        member.setRole(ROLE_OWNER);
        return workspaceMemberRepository.save(member);
    }

    private String buildUniqueSlug(String name) {
        String cleaned = name.toLowerCase(Locale.ROOT)
                .replaceAll("[^a-z0-9]+", "-")
                .replaceAll("^-+|-+$", "");
        if (cleaned.isEmpty()) {
            cleaned = "workspace";
        }
        if (cleaned.length() > 48) {
            cleaned = cleaned.substring(0, 48);
        }
        String suffix = UUID.randomUUID().toString().substring(0, 8);
        String candidate = cleaned + "-" + suffix;
        while (workspaceRepository.existsBySlug(candidate)) {
            candidate = cleaned + "-" + UUID.randomUUID().toString().substring(0, 8);
        }
        return candidate;
    }

    private AuthResponse issueTokenPair(User user, WorkspaceMember membership) {
        JwtService.IssuedToken access = jwtService.generateAccessToken(
                user.getId(), membership.getWorkspaceId(), membership.getRole());
        JwtService.IssuedToken refresh = jwtService.generateRefreshToken(
                user.getId(), membership.getWorkspaceId(), membership.getRole());

        RefreshToken refreshEntity = new RefreshToken();
        refreshEntity.setJti(refresh.jti());
        refreshEntity.setUserId(user.getId());
        refreshEntity.setWorkspaceId(membership.getWorkspaceId());
        refreshEntity.setTokenHash(TokenHashUtil.sha256Hex(refresh.token()));
        refreshEntity.setExpiresAt(refresh.expiresAt());
        refreshTokenRepository.save(refreshEntity);

        UserProfileResponse profile = UserService.toProfileResponse(user, membership.getWorkspaceId(), membership.getRole());
        return new AuthResponse(
                access.token(),
                refresh.token(),
                "Bearer",
                jwtService.getAccessExpirationSeconds(),
                profile);
    }

    private ApiException invalidCredentials() {
        return new ApiException(
                HttpStatus.UNAUTHORIZED,
                "invalid_credentials",
                "Invalid email or password");
    }
}
