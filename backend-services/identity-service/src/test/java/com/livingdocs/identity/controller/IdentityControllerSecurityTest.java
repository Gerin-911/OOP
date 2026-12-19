package com.livingdocs.identity.controller;

import com.livingdocs.identity.config.JwtProperties;
import com.livingdocs.identity.dto.UserProfileResponse;
import com.livingdocs.identity.exception.GlobalExceptionHandler;
import com.livingdocs.identity.security.AuthenticatedUser;
import com.livingdocs.identity.security.JwtAuthenticationFilter;
import com.livingdocs.identity.security.JwtService;
import com.livingdocs.identity.security.TokenRevocationStore;
import com.livingdocs.identity.service.AuthService;
import com.livingdocs.identity.service.UserService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

import java.util.Map;
import java.util.UUID;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@ExtendWith(MockitoExtension.class)
class IdentityControllerSecurityTest {

    private static final String TEST_SECRET = "dev-livingdocs-jwt-secret-key-min-32-chars-2026";

    @Mock
    private AuthService authService;
    @Mock
    private UserService userService;
    @Mock
    private TokenRevocationStore tokenRevocationStore;

    private JwtService jwtService;
    private MockMvc mockMvc;

    @BeforeEach
    void setUp() {
        JwtProperties props = new JwtProperties();
        props.setSecret(TEST_SECRET);
        props.setAccessExpirationMs(900_000L);
        props.setRefreshExpirationMs(604_800_000L);
        jwtService = new JwtService(props);

        JwtAuthenticationFilter jwtFilter = new JwtAuthenticationFilter(jwtService, tokenRevocationStore);

        mockMvc = MockMvcBuilders
                .standaloneSetup(new AuthController(authService), new UserController(userService))
                .setControllerAdvice(new GlobalExceptionHandler())
                .addFilters(jwtFilter)
                .build();
    }

    @Test
    void usersMeRejectsMissingTokenRefreshTokenAndSpoofedHeaders() throws Exception {
        mockMvc.perform(get("/api/v1/users/me"))
                .andExpect(status().isUnauthorized());

        UUID userId = UUID.randomUUID();
        UUID workspaceId = UUID.randomUUID();
        JwtService.IssuedToken refreshToken = jwtService.generateRefreshToken(userId, workspaceId, "OWNER");
        mockMvc.perform(get("/api/v1/users/me")
                        .header("Authorization", "Bearer " + refreshToken.token()))
                .andExpect(status().isUnauthorized());

        JwtService.IssuedToken accessToken = jwtService.generateAccessToken(userId, workspaceId, "MEMBER");
        when(tokenRevocationStore.isAccessTokenRevoked(accessToken.jti())).thenReturn(false);

        mockMvc.perform(get("/api/v1/users/me")
                        .header("Authorization", "Bearer " + accessToken.token())
                        .header(JwtAuthenticationFilter.HEADER_USER_ID, UUID.randomUUID().toString())
                        .header(JwtAuthenticationFilter.HEADER_TENANT_ID, workspaceId.toString())
                        .header(JwtAuthenticationFilter.HEADER_USER_ROLE, "OWNER"))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void usersMeRejectsRevokedAccessTokenAndAllowsValidAccessToken() throws Exception {
        UUID userId = UUID.randomUUID();
        UUID workspaceId = UUID.randomUUID();
        JwtService.IssuedToken accessToken = jwtService.generateAccessToken(userId, workspaceId, "OWNER");

        when(tokenRevocationStore.isAccessTokenRevoked(accessToken.jti())).thenReturn(true);
        mockMvc.perform(get("/api/v1/users/me")
                        .header("Authorization", "Bearer " + accessToken.token()))
                .andExpect(status().isUnauthorized());

        when(tokenRevocationStore.isAccessTokenRevoked(accessToken.jti())).thenReturn(false);
        when(userService.getCurrentUser(any(AuthenticatedUser.class)))
                .thenReturn(new UserProfileResponse(
                        userId,
                        "alice@livingdocs.dev",
                        "Alice",
                        null,
                        null,
                        Map.of(),
                        null,
                        workspaceId,
                        "OWNER"));

        mockMvc.perform(get("/api/v1/users/me")
                        .header("Authorization", "Bearer " + accessToken.token())
                        .header(JwtAuthenticationFilter.HEADER_USER_ID, userId.toString())
                        .header(JwtAuthenticationFilter.HEADER_TENANT_ID, workspaceId.toString())
                        .header(JwtAuthenticationFilter.HEADER_USER_ROLE, "OWNER"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.email").value("alice@livingdocs.dev"))
                .andExpect(jsonPath("$.workspaceId").value(workspaceId.toString()));
    }

    @Test
    void registerRejectsShortPasswordWith400() throws Exception {
        mockMvc.perform(post("/api/v1/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"email\":\"a@b.com\",\"password\":\"123\",\"fullName\":\"A\"}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error").value("validation_error"));
    }
}
