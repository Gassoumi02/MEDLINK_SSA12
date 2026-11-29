package com.medilink.user.dto;

import com.medilink.user.model.Role;

/**
 * Answer to "does this hospital / pharmacy exist?", used by the Request service.
 * exists is true only for an active, verified (status ACTIVE) user whose role is HOSPITAL or PHARMACY.
 */
public record SiteCheckResponse(
        Long id,
        boolean exists,
        Role role,
        String siteName,
        Double latitude,
        Double longitude
) {
    public static SiteCheckResponse notFound(Long id) {
        return new SiteCheckResponse(id, false, null, null, null, null);
    }
}
