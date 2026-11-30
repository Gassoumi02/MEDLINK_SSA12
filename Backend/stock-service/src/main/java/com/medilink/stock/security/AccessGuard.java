package com.medilink.stock.security;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.stereotype.Component;

import java.util.Optional;

/**
 * Who is calling. URL rules (SecurityConfig) decide what each role may do;
 * this is used to trace stock changes in the logs. When security is disabled (dev profile)
 * there is no token and the caller is "anonymous".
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

    /** preferred_username, else sub, else "anonymous" (for logs). */
    public String currentCaller() {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth != null && auth.getPrincipal() instanceof Jwt jwt) {
            String name = jwt.getClaimAsString("preferred_username");
            return name != null ? name : String.valueOf(jwt.getSubject());
        }
        return "anonymous";
    }
}
