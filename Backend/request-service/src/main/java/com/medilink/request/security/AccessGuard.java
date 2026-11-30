package com.medilink.request.security;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.stereotype.Component;

import java.util.Optional;

/**
 * Who is calling. Role rules live in SecurityConfig (URL rules); this helper gives the
 * caller's identity for audit logs. When security is disabled (dev profile) the caller is "anonymous".
 */
@Component
public class AccessGuard {

    public static final String ROLE_ADMIN = "ROLE_ADMIN";

    private final boolean securityEnabled;

    public AccessGuard(@Value("${medilink.security.enabled:true}") boolean securityEnabled) {
        this.securityEnabled = securityEnabled;
    }

    public boolean isEnabled() {
        return securityEnabled;
    }

    public boolean isAdmin() {
        if (!securityEnabled) {
            return true;
        }
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        return auth != null && auth.getAuthorities().stream()
                .anyMatch(a -> ROLE_ADMIN.equals(a.getAuthority()));
    }

    /** Keycloak "sub" of the caller, if the request carries a JWT. */
    public Optional<String> currentSubject() {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth != null && auth.getPrincipal() instanceof Jwt jwt) {
            return Optional.ofNullable(jwt.getSubject());
        }
        return Optional.empty();
    }

    /** Name for logs: preferred_username, else sub, else "anonymous". */
    public String currentUserName() {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth != null && auth.getPrincipal() instanceof Jwt jwt) {
            String name = jwt.getClaimAsString("preferred_username");
            return name != null ? name : jwt.getSubject();
        }
        return "anonymous";
    }
}
