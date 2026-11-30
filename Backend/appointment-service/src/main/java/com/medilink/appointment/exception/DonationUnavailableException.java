package com.medilink.appointment.exception;

/** Donation did not answer (Resilience4j fallback). */
public class DonationUnavailableException extends RuntimeException {

    public static final String MESSAGE = "Donation service unavailable";

    public DonationUnavailableException() {
        super(MESSAGE);
    }
}
