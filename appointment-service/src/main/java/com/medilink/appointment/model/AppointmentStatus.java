package com.medilink.appointment.model;

/** BOOKED is the only state that can move: to CANCELLED, COMPLETED or NO_SHOW. */
public enum AppointmentStatus {
    BOOKED,
    CANCELLED,
    COMPLETED,
    NO_SHOW
}
