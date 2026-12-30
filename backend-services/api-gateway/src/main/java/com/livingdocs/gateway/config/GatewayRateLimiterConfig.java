package com.livingdocs.gateway.config;

import com.livingdocs.gateway.filter.JwtAuthGlobalFilter;
import org.springframework.cloud.gateway.filter.ratelimit.KeyResolver;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpHeaders;
import reactor.core.publisher.Mono;

import java.net.InetSocketAddress;

@Configuration
public class GatewayRateLimiterConfig {

    private static final String HEADER_X_FORWARDED_FOR = "X-Forwarded-For";

    @Bean
    public KeyResolver userKeyResolver() {
        return exchange -> {
            HttpHeaders headers = exchange.getRequest().getHeaders();
            String userId = headers.getFirst(JwtAuthGlobalFilter.HEADER_USER_ID);
            if (userId != null && !userId.isBlank()) {
                return Mono.just("user:" + userId.trim());
            }

            String forwardedFor = headers.getFirst(HEADER_X_FORWARDED_FOR);
            if (forwardedFor != null && !forwardedFor.isBlank()) {
                String clientIp = forwardedFor.split(",")[0].trim();
                if (!clientIp.isEmpty()) {
                    return Mono.just("ip:" + clientIp);
                }
            }

            InetSocketAddress remoteAddress = exchange.getRequest().getRemoteAddress();
            if (remoteAddress != null && remoteAddress.getAddress() != null) {
                return Mono.just("ip:" + remoteAddress.getAddress().getHostAddress());
            }

            return Mono.just("ip:unknown");
        };
    }
}
