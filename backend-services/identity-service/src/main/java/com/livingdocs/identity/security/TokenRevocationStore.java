package com.livingdocs.identity.security;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.stereotype.Service;

import java.time.Duration;
import java.time.Instant;

@Service
public class TokenRevocationStore {

    private static final Logger log = LoggerFactory.getLogger(TokenRevocationStore.class);
    private static final String ACCESS_BLACKLIST_PREFIX = "blacklist:access:";

    private final StringRedisTemplate redisTemplate;

    public TokenRevocationStore(@Autowired(required = false) StringRedisTemplate redisTemplate) {
        this.redisTemplate = redisTemplate;
    }

    public void revokeAccessToken(String jti, Instant expiresAt) {
        if (redisTemplate == null || jti == null || jti.isBlank() || expiresAt == null) {
            return;
        }
        Duration ttl = Duration.between(Instant.now(), expiresAt);
        if (ttl.isNegative() || ttl.isZero()) {
            return;
        }
        try {
            redisTemplate.opsForValue().set(ACCESS_BLACKLIST_PREFIX + jti, "1", ttl);
        } catch (Exception ex) {
            log.warn("Failed to store revoked access token jti={} in Redis: {}", jti, ex.getMessage());
        }
    }

    public boolean isAccessTokenRevoked(String jti) {
        if (redisTemplate == null || jti == null || jti.isBlank()) {
            return false;
        }
        try {
            return Boolean.TRUE.equals(redisTemplate.hasKey(ACCESS_BLACKLIST_PREFIX + jti));
        } catch (Exception ex) {
            log.warn("Failed to check revoked access token jti={} in Redis: {}", jti, ex.getMessage());
            return false;
        }
    }
}
