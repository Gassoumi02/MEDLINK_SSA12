package com.medilink.donation.service;

import java.time.LocalDate;
import java.time.temporal.ChronoUnit;

/**
 * "At least N days between two donations" (N = medilink.donation.min-days-between, default 56).
 * A donor who gave on day D is eligible again from day D + N: on day D + N - 1 he is not.
 */
public record EligibilityRule(int minDaysBetween) {

    public EligibilityRule {
        if (minDaysBetween < 0) {
            throw new IllegalArgumentException("minDaysBetween must be >= 0");
        }
    }

    public LocalDate nextEligibleDate(LocalDate lastDonationDate) {
        return lastDonationDate.plusDays(minDaysBetween);
    }

    public boolean isEligible(LocalDate lastDonationDate, LocalDate day) {
        return lastDonationDate == null || !day.isBefore(nextEligibleDate(lastDonationDate));
    }

    /** True if two donations on these days are too close (in either order). */
    public boolean tooClose(LocalDate a, LocalDate b) {
        return Math.abs(ChronoUnit.DAYS.between(a, b)) < minDaysBetween;
    }
}
