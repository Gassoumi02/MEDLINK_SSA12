package com.medilink.request.dto;

import com.medilink.request.model.BloodGroup;
import com.medilink.request.model.BloodRequest;
import com.medilink.request.model.RequestStatus;
import com.medilink.request.model.Urgency;

import java.time.Instant;

/** Full request document, as read by the Matching service. */
public record BloodRequestResponse(
        String id,
        Long siteId,
        String siteName,
        Double latitude,
        Double longitude,
        BloodGroup bloodGroup,
        int quantity,
        Urgency urgency,
        RequestStatus status,
        String notes,
        Instant neededBy,
        Instant createdAt,
        Instant updatedAt
) {
    public static BloodRequestResponse from(BloodRequest r) {
        return new BloodRequestResponse(r.getId(), r.getSiteId(), r.getSiteName(), r.getLatitude(),
                r.getLongitude(), r.getBloodGroup(), r.getQuantity(), r.getUrgency(), r.getStatus(),
                r.getNotes(), r.getNeededBy(), r.getCreatedAt(), r.getUpdatedAt());
    }
}
