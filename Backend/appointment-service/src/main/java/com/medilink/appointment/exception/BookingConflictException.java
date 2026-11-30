package com.medilink.appointment.exception;

import lombok.Getter;

/** 409: donor not notified, duplicate booking, slot full or forbidden status transition. */
@Getter
public class BookingConflictException extends RuntimeException {

    private final String title;

    public BookingConflictException(String title, String message) {
        super(message);
        this.title = title;
    }

    public static BookingConflictException notNotified(Long donorId, String requestId) {
        return new BookingConflictException("Donor not notified",
                "Donor " + donorId + " was not notified for request " + requestId);
    }

    public static BookingConflictException duplicate(Long donorId, String requestId) {
        return new BookingConflictException("Duplicate booking",
                "Donor " + donorId + " already has a booked appointment for request " + requestId);
    }

    public static BookingConflictException slotFull(Long siteId, Object slotStart, int capacity) {
        return new BookingConflictException("Slot full",
                "Slot full: site " + siteId + " already has " + capacity + " booked appointment(s) at " + slotStart);
    }

    public static BookingConflictException transition(Long id, Object from, Object to) {
        return new BookingConflictException("Invalid status transition",
                "Appointment " + id + " is " + from + ": only a BOOKED appointment can become " + to);
    }
}
