package com.medilink.matching.client;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;

import java.time.LocalDate;

/** Donation service {@code GET /api/donations/donor/{id}/eligibility}. Dates may be null. */
@JsonIgnoreProperties(ignoreUnknown = true)
public record EligibilityDto(Long donorId, boolean eligible, LocalDate lastDonationDate, LocalDate nextEligibleDate) {
}
