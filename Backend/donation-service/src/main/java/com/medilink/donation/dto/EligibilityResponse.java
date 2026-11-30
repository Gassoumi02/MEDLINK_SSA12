package com.medilink.donation.dto;

import java.time.LocalDate;

/**
 * Used by Matching: {"donorId":5,"eligible":true,"lastDonationDate":"2026-06-01","nextEligibleDate":"2026-08-01"}.
 * Dates are yyyy-MM-dd, both null when the donor never gave blood.
 */
public record EligibilityResponse(Long donorId, boolean eligible, LocalDate lastDonationDate,
                                  LocalDate nextEligibleDate) {
}
