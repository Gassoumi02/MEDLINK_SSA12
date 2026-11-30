package com.medilink.gateway;

import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Bean;
import org.springframework.security.oauth2.jwt.BadJwtException;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.jwt.ReactiveJwtDecoder;
import reactor.core.publisher.Mono;

import java.time.Instant;
import java.util.List;
import java.util.Map;

/**
 * Replaces Keycloak in tests: "&lt;role&gt;-token" is a valid JWT of a user with that realm role
 * (admin-token, hospital-token, donor-token...). Anything else is rejected.
 */
@TestConfiguration
public class TestJwtConfig {

    public static final String ADMIN = "admin-token";
    public static final String HOSPITAL = "hospital-token";

    @Bean
    ReactiveJwtDecoder testJwtDecoder() {
        return token -> {
            if (!token.endsWith("-token")) {
                return Mono.error(new BadJwtException("Invalid token"));
            }
            String role = token.substring(0, token.length() - "-token".length());
            Jwt jwt = Jwt.withTokenValue(token)
                    .header("alg", "RS256")
                    .subject(role)
                    .issuer("http://localhost:8180/realms/medilink")
                    .claim("realm_access", Map.of("roles", List.of(role)))
                    .issuedAt(Instant.now())
                    .expiresAt(Instant.now().plusSeconds(300))
                    .build();
            return Mono.just(jwt);
        };
    }
}
