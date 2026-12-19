package com.livingdocs.gateway.filter;

import com.livingdocs.gateway.config.GatewaySecurityProperties;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.security.Keys;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.cloud.gateway.filter.GatewayFilterChain;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.mock.http.server.reactive.MockServerHttpRequest;
import org.springframework.mock.web.server.MockServerWebExchange;
import org.springframework.web.server.ServerWebExchange;
import reactor.core.publisher.Mono;

import javax.crypto.SecretKey;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.Date;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicReference;

import static org.assertj.core.api.Assertions.assertThat;

class JwtAuthGlobalFilterTest {

    private static final String TEST_SECRET = "dev-livingdocs-jwt-secret-key-min-32-chars-2026";
    private SecretKey signingKey;
    private JwtAuthGlobalFilter filter;

    @BeforeEach
    void setUp() {
        signingKey = Keys.hmacShaKeyFor(TEST_SECRET.getBytes(StandardCharsets.UTF_8));
        GatewaySecurityProperties props = new GatewaySecurityProperties();
        props.setPublicPaths(List.of("/api/v1/auth/**", "/api/v1/webhooks/**", "/actuator/health"));
        filter = new JwtAuthGlobalFilter(TEST_SECRET, props);
    }

    @Test
    void rejectsRefreshTokenOnProtectedUsersRoute() {
        String refreshToken = buildToken("refresh", true);
        MockServerWebExchange exchange = MockServerWebExchange.from(
                MockServerHttpRequest.get("/api/v1/users/me")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + refreshToken)
                        .build());

        filter.filter(exchange, ex -> Mono.empty()).block();

        assertThat(exchange.getResponse().getStatusCode()).isEqualTo(HttpStatus.UNAUTHORIZED);
    }

    @Test
    void acceptsValidAccessTokenAndInjectsInternalHeaders() {
        String accessToken = buildToken("access", true);
        MockServerWebExchange exchange = MockServerWebExchange.from(
                MockServerHttpRequest.get("/api/v1/users/me")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + accessToken)
                        .header(JwtAuthGlobalFilter.HEADER_USER_ID, "spoofed-user")
                        .build());

        AtomicReference<ServerWebExchange> forwarded = new AtomicReference<>();
        GatewayFilterChain chain = ex -> {
            forwarded.set(ex);
            return Mono.empty();
        };

        filter.filter(exchange, chain).block();

        assertThat(forwarded.get()).isNotNull();
        HttpHeaders headers = forwarded.get().getRequest().getHeaders();
        assertThat(headers.getFirst(JwtAuthGlobalFilter.HEADER_USER_ID)).isNotEqualTo("spoofed-user");
        assertThat(headers.getFirst(JwtAuthGlobalFilter.HEADER_TENANT_ID)).isNotBlank();
        assertThat(headers.getFirst(JwtAuthGlobalFilter.HEADER_USER_ROLE)).isEqualTo("OWNER");
    }

    @Test
    void stripsInternalHeadersOnPublicRoutes() {
        MockServerWebExchange exchange = MockServerWebExchange.from(
                MockServerHttpRequest.post("/api/v1/auth/login")
                        .header(JwtAuthGlobalFilter.HEADER_USER_ID, "spoofed-user")
                        .build());

        AtomicReference<ServerWebExchange> forwarded = new AtomicReference<>();
        filter.filter(exchange, ex -> {
            forwarded.set(ex);
            return Mono.empty();
        }).block();

        assertThat(forwarded.get()).isNotNull();
        assertThat(forwarded.get().getRequest().getHeaders().getFirst(JwtAuthGlobalFilter.HEADER_USER_ID)).isNull();
    }

    private String buildToken(String tokenType, boolean includeTokenType) {
        UUID userId = UUID.randomUUID();
        UUID workspaceId = UUID.randomUUID();
        var builder = Jwts.builder()
                .id(UUID.randomUUID().toString())
                .subject(userId.toString())
                .claim("user_id", userId.toString())
                .claim("workspace_id", workspaceId.toString())
                .claim("role", "OWNER")
                .issuedAt(Date.from(Instant.now()))
                .expiration(Date.from(Instant.now().plusSeconds(300)));
        if (includeTokenType) {
            builder.claim("token_type", tokenType);
        }
        return builder.signWith(signingKey, Jwts.SIG.HS256).compact();
    }
}
