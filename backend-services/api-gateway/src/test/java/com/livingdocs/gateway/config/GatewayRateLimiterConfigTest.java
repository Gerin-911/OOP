package com.livingdocs.gateway.config;

import com.livingdocs.gateway.filter.JwtAuthGlobalFilter;
import org.junit.jupiter.api.Test;
import org.springframework.cloud.gateway.filter.ratelimit.KeyResolver;
import org.springframework.mock.http.server.reactive.MockServerHttpRequest;
import org.springframework.mock.web.server.MockServerWebExchange;

import java.net.InetSocketAddress;

import static org.assertj.core.api.Assertions.assertThat;

class GatewayRateLimiterConfigTest {

    private final KeyResolver keyResolver = new GatewayRateLimiterConfig().userKeyResolver();

    @Test
    void resolvesUserIdHeaderWhenAuthenticated() {
        MockServerWebExchange exchange = MockServerWebExchange.from(
                MockServerHttpRequest.get("/api/v1/workspaces")
                        .header(JwtAuthGlobalFilter.HEADER_USER_ID, "user-123")
                        .build());

        assertThat(keyResolver.resolve(exchange).block()).isEqualTo("user:user-123");
    }

    @Test
    void fallsBackToForwardedIpThenRemoteAddressOnPublicRoutes() {
        MockServerWebExchange forwardedExchange = MockServerWebExchange.from(
                MockServerHttpRequest.post("/api/v1/auth/login")
                        .header("X-Forwarded-For", "203.0.113.10, 10.0.0.1")
                        .build());
        assertThat(keyResolver.resolve(forwardedExchange).block()).isEqualTo("ip:203.0.113.10");

        MockServerWebExchange remoteExchange = MockServerWebExchange.from(
                MockServerHttpRequest.post("/api/v1/auth/login")
                        .remoteAddress(new InetSocketAddress("192.168.1.55", 50000))
                        .build());
        assertThat(keyResolver.resolve(remoteExchange).block()).isEqualTo("ip:192.168.1.55");
    }
}
