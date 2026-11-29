package com.medilink.user.exception;

/** A Keycloak Admin REST API call failed (Keycloak down, timeout, bad credentials...) (503). */
public class KeycloakUnavailableException extends RuntimeException {
    public KeycloakUnavailableException(String message, Throwable cause) {
        super(message, cause);
    }
}
