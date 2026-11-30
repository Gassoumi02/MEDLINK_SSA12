package com.medilink.request.exception;

public class RequestNotFoundException extends RuntimeException {
    public RequestNotFoundException(String id) {
        super("Blood request " + id + " not found");
    }
}
