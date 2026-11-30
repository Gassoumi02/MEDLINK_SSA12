package com.medilink.matching.model;

/** A donor proposed for a request, with the distance to the requesting site. */
public record MatchedDonor(Long donorId, String firstName, String lastName, BloodGroup bloodGroup,
                           String city, double distanceKm) {
}
