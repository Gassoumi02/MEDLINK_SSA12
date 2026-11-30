package com.medilink.user.security;

import com.medilink.user.model.User;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.stereotype.Component;

import java.util.Optional;

/**
 * Ownership checks that URL rules cannot express ("only the user himself or an admin").
 * When security is disabled (dev profile) every check passes.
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

    /** Who the caller is, for audit fields: the token's preferred_username, else its sub. */
    public Optional<String> currentUsername() {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth != null && auth.getPrincipal() instanceof Jwt jwt) {
            String username = jwt.getClaimAsString("preferred_username");
            return Optional.ofNullable(username != null && !username.isBlank() ? username : jwt.getSubject());
        }
        return Optional.empty();
    }

    public void checkOwnerOrAdmin(User target) {
        if (isAdmin()) {
            return;
        }
        String sub = currentSubject().orElse(null);
        if (sub == null || !sub.equals(target.getKeycloakId())) {
            throw new AccessDeniedException("You can only modify your own profile");
        }
    }
}
