package com.medilink.request.exception;

/** The User service is still unreachable (fallback answered), so the site cannot be verified (503). */
public class UserServiceUnavailableException extends RuntimeException {
    public UserServiceUnavailableException(String message) {
        super(message);
    }
}
