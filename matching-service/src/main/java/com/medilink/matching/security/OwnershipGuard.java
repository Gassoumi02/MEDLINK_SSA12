package com.medilink.matching.security;

import com.medilink.matching.client.UserClient;
import com.medilink.matching.client.UserDto;
import com.medilink.matching.exception.UserServiceUnavailableException;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.stereotype.Component;

import java.time.Duration;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import java.util.function.LongSupplier;
import java.util.stream.Collectors;

/**
 * Ownership rule: a caller with ROLE_DONOR (and not ROLE_ADMIN) may only read / mark his own alerts.
 * His MediLink user id comes from User {@code GET /api/users/me} (token relayed) and is cached per
 * JWT "sub" for {@code medilink.ownership.cache-ttl} (default 5 min).
 * <ul>
 *   <li>other donor id, or no MediLink profile (404) → 403 "You can only act for your own donor profile"</li>
 *   <li>User down (fallback 503) → {@link UserServiceUnavailableException} → 503 "User service unavailable"</li>
 * </ul>
 * Hospital, pharmacy and admin callers are not checked. With security disabled (dev) every check passes.
 */
@Slf4j
@Component
public class OwnershipGuard {

    public static final String MESSAGE = "You can only act for your own donor profile";
    static final String ROLE_DONOR = "ROLE_DONOR";

    private record CachedId(long userId, long expiresAtNanos) {
    }

    private final boolean securityEnabled;
    private final UserClient userClient;
    private final long ttlNanos;
    private final LongSupplier nanoTime;
    private final Map<String, CachedId> cache = new ConcurrentHashMap<>();

    @Autowired
    public OwnershipGuard(@Value("${medilink.security.enabled:true}") boolean securityEnabled,
                          UserClient userClient,
                          @Value("${medilink.ownership.cache-ttl:5m}") Duration ttl) {
        this(securityEnabled, userClient, ttl, System::nanoTime);
    }

    OwnershipGuard(boolean securityEnabled, UserClient userClient, Duration ttl, LongSupplier nanoTime) {
        this.securityEnabled = securityEnabled;
        this.userClient = userClient;
        this.ttlNanos = ttl.toNanos();
        this.nanoTime = nanoTime;
    }

    /** True when the current caller is a donor (not admin) whose donor ids must be checked. */
    public boolean appliesToCaller() {
        if (!securityEnabled) {
            return false;
        }
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth == null) {
            return false;
        }
        Set<String> roles = auth.getAuthorities().stream().map(GrantedAuthority::getAuthority)
                .collect(Collectors.toSet());
        return roles.contains(ROLE_DONOR) && !roles.contains(AccessGuard.ROLE_ADMIN);
    }

    /** Throws 403 unless the caller may act for {@code donorId} (see class comment). */
    public void checkOwnDonor(Long donorId) {
        if (!appliesToCaller()) {
            return;
        }
        Long own = currentUserId();
        if (own == null || !Objects.equals(own, donorId)) {
            log.info("Ownership refused: caller {} (user {}) acted for donor {}", subject(), own, donorId);
            throw new AccessDeniedException(MESSAGE);
        }
    }

    /** The caller's MediLink user id (cached per "sub"), or null when he has no profile in User. */
    Long currentUserId() {
        String sub = subject();
        long now = nanoTime.getAsLong();
        if (sub != null) {
            CachedId cached = cache.get(sub);
            if (cached != null && now - cached.expiresAtNanos() < 0) {
                return cached.userId();
            }
        }
        ResponseEntity<UserDto> answer = userClient.me();
        if (answer == null || answer.getStatusCode().value() == HttpStatus.SERVICE_UNAVAILABLE.value()) {
            throw new UserServiceUnavailableException();
        }
        UserDto me = answer.getBody();
        if (!answer.getStatusCode().is2xxSuccessful() || me == null || me.id() == null) {
            return null; // 404: no MediLink profile for this account
        }
        if (sub != null) {
            cache.put(sub, new CachedId(me.id(), now + ttlNanos));
        }
        return me.id();
    }

    /** Empties the sub → user id cache (tests). */
    public void clearCache() {
        cache.clear();
    }

    private static String subject() {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth != null && auth.getPrincipal() instanceof Jwt jwt) {
            return jwt.getSubject();
        }
        return null;
    }
}
