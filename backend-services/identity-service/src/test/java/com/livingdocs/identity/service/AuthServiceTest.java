package com.livingdocs.identity.service;

import com.livingdocs.identity.config.JwtProperties;
import com.livingdocs.identity.dto.AuthResponse;
import com.livingdocs.identity.dto.GitHubCallbackRequest;
import com.livingdocs.identity.dto.LoginRequest;
import com.livingdocs.identity.dto.LogoutRequest;
import com.livingdocs.identity.dto.RefreshTokenRequest;
import com.livingdocs.identity.dto.RegisterRequest;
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
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;

import java.time.Instant;
import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class AuthServiceTest {

    private static final String TEST_SECRET = "dev-livingdocs-jwt-secret-key-min-32-chars-2026";

    @Mock
    private UserRepository userRepository;
    @Mock
    private WorkspaceRepository workspaceRepository;
    @Mock
    private WorkspaceMemberRepository workspaceMemberRepository;
    @Mock
    private RefreshTokenRepository refreshTokenRepository;
    @Mock
    private TokenRevocationStore tokenRevocationStore;
    @Mock
    private GitHubOAuthClient gitHubOAuthClient;

    private PasswordEncoder passwordEncoder;
    private JwtService jwtService;
    private AuthService authService;

    @BeforeEach
    void setUp() {
        passwordEncoder = new BCryptPasswordEncoder();
        JwtProperties jwtProps = new JwtProperties();
        jwtProps.setSecret(TEST_SECRET);
        jwtProps.setAccessExpirationMs(900_000L);
        jwtProps.setRefreshExpirationMs(604_800_000L);
        jwtService = new JwtService(jwtProps);

        authService = new AuthService(
                userRepository,
                workspaceRepository,
                workspaceMemberRepository,
                refreshTokenRepository,
                passwordEncoder,
                jwtService,
                tokenRevocationStore,
                gitHubOAuthClient);
    }

    @Test
    void registerCreatesUserAndDefaultWorkspaceWithOwnerRole() {
        when(userRepository.existsByEmailIgnoreCase("alice@livingdocs.dev")).thenReturn(false);
        when(userRepository.save(any(User.class))).thenAnswer(inv -> {
            User u = inv.getArgument(0);
            if (u.getId() == null) {
                u.setId(UUID.randomUUID());
            }
            return u;
        });
        when(workspaceRepository.existsBySlug(anyString())).thenReturn(false);
        when(workspaceRepository.save(any(Workspace.class))).thenAnswer(inv -> {
            Workspace w = inv.getArgument(0);
            if (w.getId() == null) {
                w.setId(UUID.randomUUID());
            }
            return w;
        });
        when(workspaceMemberRepository.save(any(WorkspaceMember.class))).thenAnswer(inv -> {
            WorkspaceMember m = inv.getArgument(0);
            if (m.getId() == null) {
                m.setId(UUID.randomUUID());
            }
            return m;
        });
        when(refreshTokenRepository.save(any(RefreshToken.class))).thenAnswer(inv -> inv.getArgument(0));

        AuthResponse response = authService.register(
                new RegisterRequest("Alice@LivingDocs.dev", "StrongPass123", "Alice Nguyen"));

        assertThat(response.tokenType()).isEqualTo("Bearer");
        assertThat(response.user().email()).isEqualTo("alice@livingdocs.dev");
        assertThat(response.user().role()).isEqualTo("OWNER");
        assertThat(response.user().workspaceId()).isNotNull();

        Claims accessClaims = jwtService.parseAccessToken(response.accessToken());
        assertThat(accessClaims.getSubject()).isEqualTo(response.user().id().toString());
        assertThat(accessClaims.get(JwtService.USER_ID_CLAIM, String.class)).isEqualTo(response.user().id().toString());
        assertThat(accessClaims.get(JwtService.WORKSPACE_ID_CLAIM, String.class))
                .isEqualTo(response.user().workspaceId().toString());
        assertThat(accessClaims.get(JwtService.ROLE_CLAIM, String.class)).isEqualTo("OWNER");
        assertThat(accessClaims.get(JwtService.TOKEN_TYPE_CLAIM, String.class)).isEqualTo("access");
        assertThat(accessClaims.getExpiration()).isAfter(accessClaims.getIssuedAt());
    }

    @Test
    void registerDuplicateEmailThrowsConflict() {
        when(userRepository.existsByEmailIgnoreCase("alice@livingdocs.dev")).thenReturn(true);

        assertThatThrownBy(() -> authService.register(
                new RegisterRequest("alice@livingdocs.dev", "StrongPass123", "Alice")))
                .isInstanceOf(ApiException.class)
                .extracting(ex -> ((ApiException) ex).getStatus())
                .isEqualTo(HttpStatus.CONFLICT);
    }

    @Test
    void loginSuccessReturnsValidJwtPair() {
        UUID userId = UUID.randomUUID();
        UUID workspaceId = UUID.randomUUID();
        User user = buildUser(userId, "bob@livingdocs.dev", passwordEncoder.encode("SecretPass99"), "Bob Tran");
        WorkspaceMember membership = buildMembership(workspaceId, userId, "OWNER");

        when(userRepository.findByEmailIgnoreCase("bob@livingdocs.dev")).thenReturn(Optional.of(user));
        when(workspaceMemberRepository.findFirstByUserIdOrderByJoinedAtAsc(userId)).thenReturn(Optional.of(membership));
        when(refreshTokenRepository.save(any(RefreshToken.class))).thenAnswer(inv -> inv.getArgument(0));

        AuthResponse response = authService.login(new LoginRequest("bob@livingdocs.dev", "SecretPass99"));

        Claims accessClaims = jwtService.parseAccessToken(response.accessToken());
        assertThat(accessClaims.getSubject()).isEqualTo(userId.toString());
        assertThat(accessClaims.get(JwtService.USER_ID_CLAIM, String.class)).isEqualTo(userId.toString());
        assertThat(accessClaims.get(JwtService.WORKSPACE_ID_CLAIM, String.class)).isEqualTo(workspaceId.toString());
        assertThat(accessClaims.get(JwtService.ROLE_CLAIM, String.class)).isEqualTo("OWNER");
        assertThat(accessClaims.get(JwtService.TOKEN_TYPE_CLAIM, String.class)).isEqualTo("access");

        Claims refreshClaims = jwtService.parseRefreshToken(response.refreshToken());
        assertThat(refreshClaims.get(JwtService.TOKEN_TYPE_CLAIM, String.class)).isEqualTo("refresh");
    }

    @Test
    void loginWithWrongPasswordIsRejected() {
        UUID userId = UUID.randomUUID();
        User user = buildUser(userId, "bob@livingdocs.dev", passwordEncoder.encode("CorrectPass123"), "Bob");
        when(userRepository.findByEmailIgnoreCase("bob@livingdocs.dev")).thenReturn(Optional.of(user));

        assertThatThrownBy(() -> authService.login(new LoginRequest("bob@livingdocs.dev", "WrongPass123")))
                .isInstanceOf(ApiException.class)
                .extracting(ex -> ((ApiException) ex).getStatus())
                .isEqualTo(HttpStatus.UNAUTHORIZED);
    }

    @Test
    void refreshRotatesTokenAndRejectsRevokedToken() {
        UUID userId = UUID.randomUUID();
        UUID workspaceId = UUID.randomUUID();
        User user = buildUser(userId, "carol@livingdocs.dev", passwordEncoder.encode("Pass12345"), "Carol");
        WorkspaceMember membership = buildMembership(workspaceId, userId, "ADMIN");

        JwtService.IssuedToken oldRefresh = jwtService.generateRefreshToken(userId, workspaceId, "ADMIN");
        RefreshToken stored = new RefreshToken();
        stored.setId(UUID.randomUUID());
        stored.setJti(oldRefresh.jti());
        stored.setUserId(userId);
        stored.setWorkspaceId(workspaceId);
        stored.setTokenHash(TokenHashUtil.sha256Hex(oldRefresh.token()));
        stored.setExpiresAt(oldRefresh.expiresAt());

        when(refreshTokenRepository.findByTokenHash(stored.getTokenHash())).thenReturn(Optional.of(stored));
        when(refreshTokenRepository.save(any(RefreshToken.class))).thenAnswer(inv -> inv.getArgument(0));
        when(userRepository.findById(userId)).thenReturn(Optional.of(user));
        when(workspaceMemberRepository.findByWorkspaceIdAndUserId(workspaceId, userId))
                .thenReturn(Optional.of(membership));

        AuthResponse rotated = authService.refresh(new RefreshTokenRequest(oldRefresh.token()));
        assertThat(stored.isRevoked()).isTrue();
        assertThat(rotated.refreshToken()).isNotEqualTo(oldRefresh.token());
        assertThat(rotated.user().role()).isEqualTo("ADMIN");

        // Reusing the revoked refresh token must fail with 401
        assertThatThrownBy(() -> authService.refresh(new RefreshTokenRequest(oldRefresh.token())))
                .isInstanceOf(ApiException.class)
                .extracting(ex -> ((ApiException) ex).getStatus())
                .isEqualTo(HttpStatus.UNAUTHORIZED);
    }

    @Test
    void refreshWithExpiredTokenIsRejected() {
        JwtProperties expiredProps = new JwtProperties();
        expiredProps.setSecret(TEST_SECRET);
        expiredProps.setAccessExpirationMs(900_000L);
        expiredProps.setRefreshExpirationMs(-5_000L);
        JwtService expiredJwtService = new JwtService(expiredProps);
        JwtService.IssuedToken expiredRefresh = expiredJwtService.generateRefreshToken(
                UUID.randomUUID(), UUID.randomUUID(), "OWNER");

        assertThatThrownBy(() -> authService.refresh(new RefreshTokenRequest(expiredRefresh.token())))
                .isInstanceOf(ApiException.class)
                .extracting(ex -> ((ApiException) ex).getStatus())
                .isEqualTo(HttpStatus.UNAUTHORIZED);
    }

    @Test
    void logoutRevokesRefreshTokenAndBlacklistsAccessToken() {
        UUID userId = UUID.randomUUID();
        UUID workspaceId = UUID.randomUUID();
        JwtService.IssuedToken access = jwtService.generateAccessToken(userId, workspaceId, "OWNER");
        JwtService.IssuedToken refresh = jwtService.generateRefreshToken(userId, workspaceId, "OWNER");

        RefreshToken stored = new RefreshToken();
        stored.setId(UUID.randomUUID());
        stored.setJti(refresh.jti());
        stored.setUserId(userId);
        stored.setWorkspaceId(workspaceId);
        stored.setTokenHash(TokenHashUtil.sha256Hex(refresh.token()));
        stored.setExpiresAt(refresh.expiresAt());

        when(refreshTokenRepository.findByTokenHash(stored.getTokenHash())).thenReturn(Optional.of(stored));
        when(refreshTokenRepository.save(any(RefreshToken.class))).thenAnswer(inv -> inv.getArgument(0));

        authService.logout(new LogoutRequest(refresh.token()), "Bearer " + access.token());

        assertThat(stored.isRevoked()).isTrue();
        ArgumentCaptor<Instant> expCaptor = ArgumentCaptor.forClass(Instant.class);
        verify(tokenRevocationStore).revokeAccessToken(eq(access.jti()), expCaptor.capture());
        assertThat(expCaptor.getValue()).isAfter(Instant.now());
    }

    @Test
    void githubCallbackCreatesNewUserAndWorkspaceAndIssuesValidJwtPair() {
        when(gitHubOAuthClient.exchangeCodeForAccessToken("gh-code-123", "http://localhost:3000/callback"))
                .thenReturn("gh-access-token");
        when(gitHubOAuthClient.fetchUserProfile("gh-access-token"))
                .thenReturn(new GitHubUserProfile(
                        987654L,
                        "octodev",
                        "Octo Dev",
                        "octo@livingdocs.dev",
                        "https://avatars.githubusercontent.com/u/987654"));

        when(userRepository.findByGithubId(987654L)).thenReturn(Optional.empty());
        when(userRepository.findByEmailIgnoreCase("octo@livingdocs.dev")).thenReturn(Optional.empty());
        when(userRepository.save(any(User.class))).thenAnswer(inv -> {
            User u = inv.getArgument(0);
            if (u.getId() == null) {
                u.setId(UUID.randomUUID());
            }
            return u;
        });
        when(workspaceMemberRepository.findFirstByUserIdOrderByJoinedAtAsc(any(UUID.class)))
                .thenReturn(Optional.empty());
        when(workspaceRepository.existsBySlug(anyString())).thenReturn(false);
        when(workspaceRepository.save(any(Workspace.class))).thenAnswer(inv -> {
            Workspace w = inv.getArgument(0);
            if (w.getId() == null) {
                w.setId(UUID.randomUUID());
            }
            return w;
        });
        when(workspaceMemberRepository.save(any(WorkspaceMember.class))).thenAnswer(inv -> {
            WorkspaceMember m = inv.getArgument(0);
            if (m.getId() == null) {
                m.setId(UUID.randomUUID());
            }
            return m;
        });
        when(refreshTokenRepository.save(any(RefreshToken.class))).thenAnswer(inv -> inv.getArgument(0));

        AuthResponse response = authService.githubCallback(
                new GitHubCallbackRequest("gh-code-123", "http://localhost:3000/callback"));

        assertThat(response.user().email()).isEqualTo("octo@livingdocs.dev");
        assertThat(response.user().githubUsername()).isEqualTo("octodev");
        assertThat(response.user().role()).isEqualTo("OWNER");

        Claims claims = jwtService.parseAccessToken(response.accessToken());
        assertThat(claims.getSubject()).isEqualTo(response.user().id().toString());
        assertThat(claims.get(JwtService.WORKSPACE_ID_CLAIM, String.class))
                .isEqualTo(response.user().workspaceId().toString());
    }

    private User buildUser(UUID id, String email, String passwordHash, String fullName) {
        User user = new User();
        user.setId(id);
        user.setEmail(email);
        user.setPasswordHash(passwordHash);
        user.setFullName(fullName);
        return user;
    }

    private WorkspaceMember buildMembership(UUID workspaceId, UUID userId, String role) {
        WorkspaceMember membership = new WorkspaceMember();
        membership.setId(UUID.randomUUID());
        membership.setWorkspaceId(workspaceId);
        membership.setUserId(userId);
        membership.setRole(role);
        return membership;
    }
}
