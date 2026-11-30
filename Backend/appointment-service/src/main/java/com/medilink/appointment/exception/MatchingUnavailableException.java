package com.medilink.appointment.exception;

/** Matching did not answer (Resilience4j fallback). 503. */
public class MatchingUnavailableException extends RuntimeException {

    public static final String MESSAGE = "Booking refused: matching service unavailable, please try again later";

    public MatchingUnavailableException() {
        super(MESSAGE);
    }
}
