package com.medilink.user.exception;

/** A business rule on the user's role-specific fields is broken (400). */
public class InvalidUserException extends RuntimeException {
    public InvalidUserException(String message) {
        super(message);
    }
}
