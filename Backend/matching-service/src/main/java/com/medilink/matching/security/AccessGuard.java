package com.medilink.matching.security;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.stereotype.Component;

import java.util.Arrays;
import java.util.Optional;
import java.util.Set;
import java.util.stream.Collectors;

/**
 * Role checks done in code, on top of the URL rules of SecurityConfig.
 * When security is disabled (dev profile) every check passes.
 */
@Component
public class AccessGuard {

    public static final String ROLE_ADMIN = "ROLE_ADMIN";
    public static final String ROLE_HOSPITAL = "ROLE_HOSPITAL";
    public static final String ROLE_PHARMACY = "ROLE_PHARMACY";

    private final boolean securityEnabled;

    public AccessGuard(@Value("${medilink.security.enabled:true}") boolean securityEnabled) {
        this.securityEnabled = securityEnabled;
    }

    public boolean isEnabled() {
        return securityEnabled;
    }

    public boolean hasAnyRole(String... roles) {
        if (!securityEnabled) {
            return true;
        }
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth == null) {
            return false;
        }
        Set<String> wanted = Arrays.stream(roles).collect(Collectors.toSet());
        return auth.getAuthorities().stream().anyMatch(a -> wanted.contains(a.getAuthority()));
    }

    /** Keycloak "sub" of the caller, if the request carries a JWT. */
    public Optional<String> currentSubject() {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth != null && auth.getPrincipal() instanceof Jwt jwt) {
            return Optional.ofNullable(jwt.getSubject());
        }
        return Optional.empty();
    }

    /** Only hospitals, pharmacies and admins may start a matching. */
    public void checkCanMatch() {
        if (!hasAnyRole(ROLE_HOSPITAL, ROLE_PHARMACY, ROLE_ADMIN)) {
            throw new AccessDeniedException("Only a hospital, a pharmacy or an admin can start a matching");
        }
    }
}
