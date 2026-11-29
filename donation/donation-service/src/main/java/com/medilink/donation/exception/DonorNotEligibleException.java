package com.medilink.donation.exception;

import java.time.LocalDate;

/** The donor gave blood less than medilink.donation.min-days-between days before (409). */
public class DonorNotEligibleException extends RuntimeException {

    private final LocalDate nextEligibleDate;

    public DonorNotEligibleException(Long donorId, LocalDate nextEligibleDate) {
        super("Donor " + donorId + " is not eligible until " + nextEligibleDate);
        this.nextEligibleDate = nextEligibleDate;
    }

    public LocalDate getNextEligibleDate() {
        return nextEligibleDate;
    }
}
