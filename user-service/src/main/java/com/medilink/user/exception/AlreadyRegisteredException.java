package com.medilink.user.exception;

/** The logged-in Keycloak account already has a MediLink profile (409). */
public class AlreadyRegisteredException extends RuntimeException {
    public AlreadyRegisteredException() {
        super("This account already has a MediLink profile");
    }
}
