package com.medilink.donation.security;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.stereotype.Component;

import java.util.Optional;

/**
 * Who is calling. Role rules are URL rules in SecurityConfig; this gives the caller identity
 * (used to log who recorded a donation). When security is disabled (dev profile) there is no caller.
 */
@Component
public class AccessGuard {

    private final boolean securityEnabled;

    public AccessGuard(@Value("${medilink.security.enabled:true}") boolean securityEnabled) {
        this.securityEnabled = securityEnabled;
    }

    public boolean isEnabled() {
        return securityEnabled;
    }

    /** Keycloak "sub" of the caller, if the request carries a JWT. */
    public Optional<String> currentSubject() {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth != null && auth.getPrincipal() instanceof Jwt jwt) {
            return Optional.ofNullable(jwt.getSubject());
        }
        return Optional.empty();
    }

    /** "preferred_username" (or sub) of the caller, "anonymous" when there is none. */
    public String currentUserLabel() {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth != null && auth.getPrincipal() instanceof Jwt jwt) {
            String username = jwt.getClaimAsString("preferred_username");
            return username != null ? username : jwt.getSubject();
        }
        return "anonymous";
    }
}
