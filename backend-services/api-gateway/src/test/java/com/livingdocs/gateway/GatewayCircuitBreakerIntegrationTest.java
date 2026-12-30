package com.livingdocs.gateway;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.cloud.gateway.filter.ratelimit.RateLimiter;
import org.springframework.cloud.gateway.filter.ratelimit.RedisRateLimiter;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.reactive.server.WebTestClient;
import reactor.core.publisher.Mono;

import java.util.Map;

import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.when;

@SpringBootTest(
        webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT,
        properties = {
                "IDENTITY_SERVICE_HOST=127.0.0.1",
                "IDENTITY_SERVICE_PORT=59999"
        }
)
class GatewayCircuitBreakerIntegrationTest {

    @Autowired
    private WebTestClient webTestClient;

    @MockitoBean
    private RedisRateLimiter redisRateLimiter;

    @Test
    void returns503FallbackWhenDownstreamServiceIsUnavailable() {
        when(redisRateLimiter.isAllowed(anyString(), anyString()))
                .thenReturn(Mono.just(new RateLimiter.Response(true, Map.of("X-RateLimit-Remaining", "99"))));

        webTestClient.post()
                .uri("/api/v1/auth/login")
                .exchange()
                .expectStatus().isEqualTo(503)
                .expectHeader().valueEquals("Retry-After", "15")
                .expectBody()
                .jsonPath("$.success").isEqualTo(false)
                .jsonPath("$.error.errorCode").isEqualTo("SERVICE_UNAVAILABLE");
    }

    @Test
    void returns429WhenRateLimitExceeded() {
        when(redisRateLimiter.isAllowed(anyString(), anyString()))
                .thenReturn(Mono.just(new RateLimiter.Response(false, Map.of("X-RateLimit-Remaining", "0"))));

        webTestClient.post()
                .uri("/api/v1/auth/login")
                .exchange()
                .expectStatus().isEqualTo(429);
    }
}
