package com.medilink.appointment.exception;

/** User did not answer (Resilience4j fallback). 503 when it blocks a request (ownership check). */
public class UserServiceUnavailableException extends RuntimeException {

    public static final String MESSAGE = "User service unavailable";

    public UserServiceUnavailableException() {
        super(MESSAGE);
    }
}
