package com.medilink.request.client;

/**
 * Answer of User GET /api/users/sites/{id}/exists.
 * unavailable is never sent by the User service: it is set only by the fallback,
 * when the User service could not be reached (down, error, timeout, open circuit).
 */
public record SiteCheck(
        Long id,
        boolean exists,
        String role,
        String siteName,
        Double latitude,
        Double longitude,
        boolean unavailable
) {
    public static SiteCheck unavailable(Long id) {
        return new SiteCheck(id, false, null, null, null, null, true);
    }
}
