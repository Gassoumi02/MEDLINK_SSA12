package com.medilink.matching.client;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import com.medilink.matching.model.BloodGroup;

/** The part of Request service's BloodRequest that Matching needs. */
@JsonIgnoreProperties(ignoreUnknown = true)
public record RequestDto(String id, Long siteId, String siteName, Double latitude, Double longitude,
                         BloodGroup bloodGroup, Integer quantity, String urgency, String status) {

    public boolean hasPosition() {
        return latitude != null && longitude != null;
    }
}
