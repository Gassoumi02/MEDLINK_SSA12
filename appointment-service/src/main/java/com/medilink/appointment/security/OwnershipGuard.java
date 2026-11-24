package com.medilink.appointment.security;

import com.medilink.appointment.client.UserClient;
import com.medilink.appointment.client.UserDto;
import com.medilink.appointment.exception.UserNotFoundException;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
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
 * Ownership rule: a caller with ROLE_DONOR (and not ROLE_ADMIN) may only act for his own donor id.
 * His MediLink user id comes from User {@code GET /api/users/me} (token relayed) and is cached per
 * JWT "sub" for {@code medilink.ownership.cache-ttl} (default 5 min).
 * <ul>
 *   <li>other donor id, or no MediLink profile → 403 "You can only act for your own donor profile"</li>
 *   <li>User down (fallback) → UserServiceUnavailableException → 503 "User service unavailable"</li>
 * </ul>
 * Hospital, pharmacy and admin callers are not checked. With security disabled (dev) every check passes.
 */
@Slf4j
@Component
public class OwnershipGuard {

    public static final String MESSAGE = "You can only act for your own donor profile";
    static final String ROLE_DONOR = "ROLE_DONOR";
    static final String ROLE_ADMIN = "ROLE_ADMIN";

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
        return roles.contains(ROLE_DONOR) && !roles.contains(ROLE_ADMIN);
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
        UserDto me;
        try {
            me = userClient.me(); // UserServiceUnavailableException (503) propagates
        } catch (UserNotFoundException e) {
            return null;
        }
        if (me == null || me.id() == null) {
            return null;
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
