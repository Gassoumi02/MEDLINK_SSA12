package com.medilink.appointment.exception;

/** User answered 404: the caller (or the donor) has no MediLink profile. */
public class UserNotFoundException extends RuntimeException {

    public UserNotFoundException(String message) {
        super(message);
    }
}
