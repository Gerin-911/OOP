package com.livingdocs.identity.security;

import com.livingdocs.identity.config.JwtProperties;
import io.jsonwebtoken.Claims;
import io.jsonwebtoken.JwtException;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.security.Keys;
import org.junit.jupiter.api.Test;

import javax.crypto.SecretKey;
import java.nio.charset.StandardCharsets;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class JwtServiceTest {

    private static final String TEST_SECRET = "dev-livingdocs-jwt-secret-key-min-32-chars-2026";

    private JwtService createJwtService(long accessMs, long refreshMs) {
        JwtProperties props = new JwtProperties();
        props.setSecret(TEST_SECRET);
        props.setAccessExpirationMs(accessMs);
        props.setRefreshExpirationMs(refreshMs);
        return new JwtService(props);
    }

    @Test
    void accessTokenContainsRequiredClaimsAndMatchesGatewayUtf8SigningKey() {
        JwtService jwtService = createJwtService(900_000L, 604_800_000L);
        UUID userId = UUID.randomUUID();
        UUID workspaceId = UUID.randomUUID();

        JwtService.IssuedToken issued = jwtService.generateAccessToken(userId, workspaceId, "OWNER");

        SecretKey gatewayKey = Keys.hmacShaKeyFor(TEST_SECRET.getBytes(StandardCharsets.UTF_8));
        Claims claims = Jwts.parser()
                .verifyWith(gatewayKey)
                .build()
                .parseSignedClaims(issued.token())
                .getPayload();

        assertThat(claims.getSubject()).isEqualTo(userId.toString());
        assertThat(claims.get(JwtService.USER_ID_CLAIM, String.class)).isEqualTo(userId.toString());
        assertThat(claims.get(JwtService.WORKSPACE_ID_CLAIM, String.class)).isEqualTo(workspaceId.toString());
        assertThat(claims.get(JwtService.ROLE_CLAIM, String.class)).isEqualTo("OWNER");
        assertThat(claims.get(JwtService.TOKEN_TYPE_CLAIM, String.class)).isEqualTo("access");
        assertThat(claims.getId()).isNotBlank();
        assertThat(claims.getIssuedAt()).isNotNull();
        assertThat(claims.getExpiration()).isAfter(claims.getIssuedAt());
    }

    @Test
    void refreshTokenIsRejectedByParseAccessToken() {
        JwtService jwtService = createJwtService(900_000L, 604_800_000L);
        JwtService.IssuedToken refresh = jwtService.generateRefreshToken(
                UUID.randomUUID(), UUID.randomUUID(), "OWNER");

        Claims refreshClaims = jwtService.parseRefreshToken(refresh.token());
        assertThat(refreshClaims.get(JwtService.TOKEN_TYPE_CLAIM, String.class)).isEqualTo("refresh");

        assertThatThrownBy(() -> jwtService.parseAccessToken(refresh.token()))
                .isInstanceOf(JwtException.class)
                .hasMessageContaining("access token");
    }

    @Test
    void expiredTokenIsRejected() {
        JwtService jwtService = createJwtService(-10_000L, -10_000L);
        JwtService.IssuedToken expired = jwtService.generateAccessToken(
                UUID.randomUUID(), UUID.randomUUID(), "MEMBER");

        assertThatThrownBy(() -> jwtService.parseAccessToken(expired.token()))
                .isInstanceOf(JwtException.class);
    }
}
