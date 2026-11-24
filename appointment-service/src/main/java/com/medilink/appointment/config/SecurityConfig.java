package com.medilink.appointment.config;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.convert.converter.Converter;
import org.springframework.http.HttpMethod;
import org.springframework.security.authentication.AbstractAuthenticationToken;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configurers.AbstractHttpConfigurer;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationConverter;
import org.springframework.security.web.SecurityFilterChain;

import java.util.Collection;
import java.util.List;
import java.util.Map;

/**
 * JWT resource server validated against Keycloak.
 * Set medilink.security.enabled=false (dev profile) to run without Keycloak.
 */
@Configuration
public class SecurityConfig {

    private static final String[] PUBLIC = {
            "/swagger-ui.html", "/swagger-ui/**", "/v3/api-docs/**",
            "/actuator/health/**", "/actuator/info", "/error"
    };

    private static final String DONOR = "DONOR";
    private static final String HOSPITAL = "HOSPITAL";
    private static final String PHARMACY = "PHARMACY";
    private static final String ADMIN = "ADMIN";

    @Value("${medilink.security.enabled:true}")
    private boolean securityEnabled;

    @Bean
    SecurityFilterChain securityFilterChain(HttpSecurity http) throws Exception {
        http.csrf(AbstractHttpConfigurer::disable)
                .sessionManagement(s -> s.sessionCreationPolicy(SessionCreationPolicy.STATELESS));

        if (!securityEnabled) {
            http.authorizeHttpRequests(a -> a.anyRequest().permitAll())
                    .headers(h -> h.frameOptions(f -> f.sameOrigin())); // H2 console in dev
            return http.build();
        }

        http.authorizeHttpRequests(a -> a
                        .requestMatchers(PUBLIC).permitAll()
                        .requestMatchers(HttpMethod.POST, "/api/appointments").hasAnyRole(DONOR, ADMIN)
                        .requestMatchers(HttpMethod.PATCH, "/api/appointments/*/cancel").hasAnyRole(DONOR, ADMIN)
                        .requestMatchers(HttpMethod.PATCH, "/api/appointments/*/complete",
                                "/api/appointments/*/no-show").hasAnyRole(HOSPITAL, ADMIN)
                        // slots: any authenticated user; the site's appointment list: site staff and admin
                        .requestMatchers(HttpMethod.GET, "/api/appointments/site/*/slots").authenticated()
                        .requestMatchers(HttpMethod.GET, "/api/appointments/site/**")
                        .hasAnyRole(HOSPITAL, PHARMACY, ADMIN)
                        .requestMatchers("/api/**").authenticated()
                        .anyRequest().denyAll())
                .oauth2ResourceServer(o -> o.jwt(j -> j.jwtAuthenticationConverter(keycloakConverter())));
        return http.build();
    }

    /** Maps Keycloak realm roles (realm_access.roles = ["donor", ...]) to ROLE_DONOR, ... */
    @Bean
    Converter<Jwt, AbstractAuthenticationToken> keycloakConverter() {
        JwtAuthenticationConverter converter = new JwtAuthenticationConverter();
        converter.setJwtGrantedAuthoritiesConverter(SecurityConfig::realmRoles);
        converter.setPrincipalClaimName("sub");
        return converter;
    }

    @SuppressWarnings("unchecked")
    public static Collection<GrantedAuthority> realmRoles(Jwt jwt) {
        Object realmAccess = jwt.getClaims().get("realm_access");
        if (!(realmAccess instanceof Map<?, ?> map) || !(map.get("roles") instanceof Collection<?> roles)) {
            return List.of();
        }
        return ((Collection<Object>) roles).stream()
                .map(r -> (GrantedAuthority) new SimpleGrantedAuthority("ROLE_" + r.toString().toUpperCase()))
                .toList();
    }
}
