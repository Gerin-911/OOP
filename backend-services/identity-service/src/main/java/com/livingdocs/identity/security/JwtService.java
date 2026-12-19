package com.livingdocs.identity.security;

import com.livingdocs.identity.config.JwtProperties;
import io.jsonwebtoken.Claims;
import io.jsonwebtoken.JwtException;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.security.Keys;
import org.springframework.stereotype.Service;

import javax.crypto.SecretKey;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.Date;
import java.util.UUID;

@Service
public class JwtService {

    public static final String TOKEN_TYPE_CLAIM = "token_type";
    public static final String TOKEN_TYPE_ACCESS = "access";
    public static final String TOKEN_TYPE_REFRESH = "refresh";
    public static final String USER_ID_CLAIM = "user_id";
    public static final String WORKSPACE_ID_CLAIM = "workspace_id";
    public static final String ROLE_CLAIM = "role";

    private final SecretKey signingKey;
    private final long accessExpirationMs;
    private final long refreshExpirationMs;

    public JwtService(JwtProperties properties) {
        String secret = properties.getSecret();
        if (secret == null || secret.isEmpty()) {
            throw new IllegalArgumentException("jwt.secret must not be blank");
        }
        // Matches api-gateway JwtAuthGlobalFilter: raw UTF-8 bytes, NOT Base64 decode
        byte[] keyBytes = secret.getBytes(StandardCharsets.UTF_8);
        if (keyBytes.length < 32) {
            throw new IllegalArgumentException(
                    "jwt.secret must be at least 32 bytes (256 bits) for HS256");
        }
        this.signingKey = Keys.hmacShaKeyFor(keyBytes);
        this.accessExpirationMs = properties.getAccessExpirationMs();
        this.refreshExpirationMs = properties.getRefreshExpirationMs();
    }

    public IssuedToken generateAccessToken(UUID userId, UUID workspaceId, String role) {
        return generateToken(userId, workspaceId, role, TOKEN_TYPE_ACCESS, accessExpirationMs);
    }

    public IssuedToken generateRefreshToken(UUID userId, UUID workspaceId, String role) {
        return generateToken(userId, workspaceId, role, TOKEN_TYPE_REFRESH, refreshExpirationMs);
    }

    private IssuedToken generateToken(
            UUID userId,
            UUID workspaceId,
            String role,
            String tokenType,
            long expirationMs) {
        Instant now = Instant.now();
        Instant expiresAt = now.plusMillis(expirationMs);
        String jti = UUID.randomUUID().toString();
        String userIdStr = userId.toString();

        String token = Jwts.builder()
                .id(jti)
                .subject(userIdStr)
                .claim(USER_ID_CLAIM, userIdStr)
                .claim(WORKSPACE_ID_CLAIM, workspaceId.toString())
                .claim(ROLE_CLAIM, role)
                .claim(TOKEN_TYPE_CLAIM, tokenType)
                .issuedAt(Date.from(now))
                .expiration(Date.from(expiresAt))
                .signWith(signingKey, Jwts.SIG.HS256)
                .compact();

        return new IssuedToken(token, jti, expiresAt);
    }

    public Claims parseAndValidate(String token) {
        return Jwts.parser()
                .verifyWith(signingKey)
                .build()
                .parseSignedClaims(token)
                .getPayload();
    }

    public Claims parseAccessToken(String token) {
        Claims claims = parseAndValidate(token);
        String tokenType = claims.get(TOKEN_TYPE_CLAIM, String.class);
        if (!TOKEN_TYPE_ACCESS.equals(tokenType)) {
            throw new JwtException("Token is not an access token");
        }
        return claims;
    }

    public Claims parseRefreshToken(String token) {
        Claims claims = parseAndValidate(token);
        String tokenType = claims.get(TOKEN_TYPE_CLAIM, String.class);
        if (!TOKEN_TYPE_REFRESH.equals(tokenType)) {
            throw new JwtException("Token is not a refresh token");
        }
        return claims;
    }

    public long getAccessExpirationSeconds() {
        return Math.max(1L, accessExpirationMs / 1000L);
    }

    public record IssuedToken(String token, String jti, Instant expiresAt) {
    }
}
