package com.medilink.matching.client;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import com.medilink.matching.model.BloodGroup;

/** Donor as returned by User service {@code GET /api/users/donors}. */
@JsonIgnoreProperties(ignoreUnknown = true)
public record DonorDto(Long id, String firstName, String lastName, BloodGroup bloodGroup,
                       Double latitude, Double longitude, String city) {

    public boolean hasPosition() {
        return latitude != null && longitude != null;
    }
}
