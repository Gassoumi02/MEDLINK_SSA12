package com.medilink.request.exception;

/** The operation is not allowed in the request's current status (409). */
public class InvalidStatusException extends RuntimeException {
    public InvalidStatusException(String message) {
        super(message);
    }
}
