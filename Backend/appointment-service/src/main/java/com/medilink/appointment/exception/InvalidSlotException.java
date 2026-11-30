package com.medilink.appointment.exception;

/** slotStart breaks a slot rule (past, not on a 30-minute boundary, outside 08:00-16:00). 400. */
public class InvalidSlotException extends RuntimeException {

    public InvalidSlotException(String message) {
        super(message);
    }
}
