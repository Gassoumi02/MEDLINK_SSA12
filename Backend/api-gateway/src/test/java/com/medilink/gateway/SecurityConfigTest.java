package com.medilink.gateway;

import com.medilink.gateway.config.SecurityConfig;
import org.junit.jupiter.api.Test;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.oauth2.jwt.Jwt;

import java.util.List;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;

class SecurityConfigTest {

    private static Jwt jwt(Map<String, Object> claims) {
        Jwt.Builder builder = Jwt.withTokenValue("t").header("alg", "none").subject("hospital");
        claims.forEach(builder::claim);
        return builder.build();
    }

    @Test
    void keycloakRealmRolesBecomeSpringRoles() {
        var roles = SecurityConfig.realmRoles(jwt(Map.of("realm_access", Map.of("roles", List.of("admin", "hospital")))));

        assertThat(roles).extracting(GrantedAuthority::getAuthority).containsExactly("ROLE_ADMIN", "ROLE_HOSPITAL");
    }

    @Test
    void tokenWithoutRealmRolesHasNoRole() {
        assertThat(SecurityConfig.realmRoles(jwt(Map.of("scope", "openid")))).isEmpty();
    }
}
