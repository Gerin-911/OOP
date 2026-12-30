package com.livingdocs.gateway.controller;

import org.springframework.cloud.gateway.route.Route;
import org.springframework.cloud.gateway.support.ServerWebExchangeUtils;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ServerWebExchange;
import reactor.core.publisher.Mono;

import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

@RestController
public class GatewayFallbackController {

    private static final String RETRY_AFTER_SECONDS = "15";

    @RequestMapping("/fallback/service-unavailable")
    public Mono<ResponseEntity<Map<String, Object>>> serviceUnavailable(ServerWebExchange exchange) {
        Route route = exchange.getAttribute(ServerWebExchangeUtils.GATEWAY_ROUTE_ATTR);
        String serviceName = route != null ? route.getId() : "downstream-service";

        Map<String, Object> error = new LinkedHashMap<>();
        error.put("errorCode", "SERVICE_UNAVAILABLE");
        error.put("message", "Dịch vụ tạm thời bận hoặc đang khởi động lại. Vui lòng thử lại sau ít giây.");
        error.put("timestamp", Instant.now().toString());
        error.put("details", List.of(Map.of(
                "field", "service",
                "message", serviceName
        )));

        Map<String, Object> body = new LinkedHashMap<>();
        body.put("success", false);
        body.put("error", error);

        return Mono.just(ResponseEntity
                .status(HttpStatus.SERVICE_UNAVAILABLE)
                .contentType(MediaType.APPLICATION_JSON)
                .header(HttpHeaders.RETRY_AFTER, RETRY_AFTER_SECONDS)
                .body(body));
    }
}
