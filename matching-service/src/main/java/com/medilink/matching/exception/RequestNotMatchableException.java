package com.medilink.matching.exception;

/** 409: the request is not OPEN, or has no position / blood group yet (e.g. TO_VERIFY). */
public class RequestNotMatchableException extends RuntimeException {

    public RequestNotMatchableException(String message) {
        super(message);
    }
}
