package com.livingdocs.gateway.controller;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.reactive.WebFluxTest;
import org.springframework.http.HttpHeaders;
import org.springframework.test.web.reactive.server.WebTestClient;

@WebFluxTest(controllers = GatewayFallbackController.class)
class GatewayFallbackControllerTest {

    @Autowired
    private WebTestClient webTestClient;

    @Test
    void returnsFriendly503ErrorResponseForGetAndPost() {
        webTestClient.get()
                .uri("/fallback/service-unavailable")
                .exchange()
                .expectStatus().isEqualTo(503)
                .expectHeader().valueEquals(HttpHeaders.RETRY_AFTER, "15")
                .expectBody()
                .jsonPath("$.success").isEqualTo(false)
                .jsonPath("$.error.errorCode").isEqualTo("SERVICE_UNAVAILABLE")
                .jsonPath("$.error.message").isNotEmpty()
                .jsonPath("$.error.timestamp").isNotEmpty();

        webTestClient.post()
                .uri("/fallback/service-unavailable")
                .exchange()
                .expectStatus().isEqualTo(503)
                .expectBody()
                .jsonPath("$.error.errorCode").isEqualTo("SERVICE_UNAVAILABLE");
    }
}
