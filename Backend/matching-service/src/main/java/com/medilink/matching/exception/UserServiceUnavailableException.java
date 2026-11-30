package com.medilink.matching.exception;

/** 503: User did not answer (fallback) while checking who the calling donor is. */
public class UserServiceUnavailableException extends RuntimeException {

    public static final String MESSAGE = "User service unavailable";

    public UserServiceUnavailableException() {
        super(MESSAGE);
    }
}
