package com.medilink.matching.model;

import java.time.Instant;

/** In-app alert sent to a donor for a blood request. At most one per (requestId, donorId). */
public record Alert(String id, String requestId, Long donorId, Long siteId, String siteName,
                    BloodGroup bloodGroup, String urgency, double distanceKm, Instant createdAt, boolean read) {

    public Alert markRead() {
        return new Alert(id, requestId, donorId, siteId, siteName, bloodGroup, urgency, distanceKm, createdAt, true);
    }
}
