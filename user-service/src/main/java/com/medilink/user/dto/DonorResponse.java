package com.medilink.user.dto;

import com.medilink.user.model.BloodGroup;

/**
 * Compact donor view used by the Matching service
 * (compatibility filter + Haversine ranking).
 */
public record DonorResponse(
        Long id,
        String firstName,
        String lastName,
        BloodGroup bloodGroup,
        Double latitude,
        Double longitude,
        String city
) {
}
