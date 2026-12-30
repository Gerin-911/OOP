package com.livingdocs.identity.security;

import io.jsonwebtoken.Claims;
import io.jsonwebtoken.JwtException;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.Locale;
import java.util.UUID;

@Component
public class JwtAuthenticationFilter extends OncePerRequestFilter {

    public static final String HEADER_USER_ID = "X-User-ID";
    public static final String HEADER_TENANT_ID = "X-Tenant-ID";
    public static final String HEADER_USER_ROLE = "X-User-Role";

    private static final String BEARER_PREFIX = "Bearer ";

    private final JwtService jwtService;
    private final TokenRevocationStore tokenRevocationStore;

    public JwtAuthenticationFilter(JwtService jwtService, TokenRevocationStore tokenRevocationStore) {
        this.jwtService = jwtService;
        this.tokenRevocationStore = tokenRevocationStore;
    }

    @Override
    protected boolean shouldNotFilter(HttpServletRequest request) {
        String path = request.getRequestURI();
        boolean isUserPath = path.equals("/api/v1/users") || path.startsWith("/api/v1/users/");
        boolean isWorkspacePath = path.equals("/api/v1/workspaces") || path.startsWith("/api/v1/workspaces/");
        return !(isUserPath || isWorkspacePath);
    }

    @Override
    protected void doFilterInternal(
            HttpServletRequest request,
            HttpServletResponse response,
            FilterChain filterChain) throws ServletException, IOException {

        String authHeader = request.getHeader(HttpHeaders.AUTHORIZATION);
        if (authHeader == null || !authHeader.startsWith(BEARER_PREFIX)) {
            writeUnauthorized(response, "Missing or invalid Authorization header");
            return;
        }

        String token = authHeader.substring(BEARER_PREFIX.length()).trim();
        if (token.isEmpty()) {
            writeUnauthorized(response, "Empty Bearer token");
            return;
        }

        final Claims claims;
        try {
            claims = jwtService.parseAccessToken(token);
        } catch (JwtException | IllegalArgumentException ex) {
            writeUnauthorized(response, "Invalid or expired access token");
            return;
        }

        String jti = claims.getId();
        if (tokenRevocationStore.isAccessTokenRevoked(jti)) {
            writeUnauthorized(response, "Access token has been revoked");
            return;
        }

        String userIdClaim = extractClaim(claims, JwtService.USER_ID_CLAIM);
        if (userIdClaim == null) {
            userIdClaim = claims.getSubject();
        }
        String workspaceIdClaim = extractClaim(claims, JwtService.WORKSPACE_ID_CLAIM);
        String roleClaim = extractClaim(claims, JwtService.ROLE_CLAIM);

        if (userIdClaim == null || workspaceIdClaim == null || roleClaim == null) {
            writeUnauthorized(response, "JWT is missing required claims (user_id, workspace_id, role)");
            return;
        }

        // Cross-check Gateway internal headers if present to prevent spoofing mismatches
        String headerUserId = trimToNull(request.getHeader(HEADER_USER_ID));
        String headerTenantId = trimToNull(request.getHeader(HEADER_TENANT_ID));
        String headerRole = trimToNull(request.getHeader(HEADER_USER_ROLE));

        if ((headerUserId != null && !headerUserId.equals(userIdClaim))
                || (headerTenantId != null && !headerTenantId.equals(workspaceIdClaim))
                || (headerRole != null && !headerRole.equals(roleClaim))) {
            writeUnauthorized(response, "Identity headers do not match verified token claims");
            return;
        }

        final UUID userId;
        final UUID workspaceId;
        try {
            userId = UUID.fromString(headerUserId != null ? headerUserId : userIdClaim);
            workspaceId = UUID.fromString(headerTenantId != null ? headerTenantId : workspaceIdClaim);
        } catch (IllegalArgumentException ex) {
            writeUnauthorized(response, "Invalid UUID in identity claims");
            return;
        }

        String role = headerRole != null ? headerRole : roleClaim;
        AuthenticatedUser principal = new AuthenticatedUser(userId, workspaceId, role, jti);
        request.setAttribute(AuthenticatedUser.REQUEST_ATTRIBUTE, principal);

        List<SimpleGrantedAuthority> authorities = List.of(
                new SimpleGrantedAuthority("ROLE_" + role.toUpperCase(Locale.ROOT)));
        UsernamePasswordAuthenticationToken authentication =
                new UsernamePasswordAuthenticationToken(principal, null, authorities);
        SecurityContextHolder.getContext().setAuthentication(authentication);

        try {
            filterChain.doFilter(request, response);
        } finally {
            SecurityContextHolder.clearContext();
        }
    }

    private String extractClaim(Claims claims, String name) {
        Object value = claims.get(name);
        return value == null ? null : trimToNull(String.valueOf(value));
    }

    private String trimToNull(String value) {
        if (value == null) {
            return null;
        }
        String trimmed = value.trim();
        return trimmed.isEmpty() ? null : trimmed;
    }

    private void writeUnauthorized(HttpServletResponse response, String message) throws IOException {
        response.setStatus(HttpStatus.UNAUTHORIZED.value());
        response.setContentType(MediaType.APPLICATION_JSON_VALUE);
        response.setCharacterEncoding(StandardCharsets.UTF_8.name());
        String body = "{\"error\":\"unauthorized\",\"message\":\"" + message + "\"}";
        response.getWriter().write(body);
    }
}
