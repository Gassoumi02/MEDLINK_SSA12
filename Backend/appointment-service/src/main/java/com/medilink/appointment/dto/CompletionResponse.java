package com.medilink.appointment.dto;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.fasterxml.jackson.annotation.JsonUnwrapped;
import lombok.Getter;

/**
 * Response of {@code PATCH /api/appointments/{id}/complete}: the appointment JSON, plus a "donation"
 * object when the donation was asked to be recorded (left out otherwise, so the old shape is kept).
 */
@Getter
public class CompletionResponse {

    @JsonUnwrapped
    private final AppointmentResponse appointment;

    @JsonInclude(JsonInclude.Include.NON_NULL)
    private final DonationOutcome donation;

    public CompletionResponse(AppointmentResponse appointment, DonationOutcome donation) {
        this.appointment = appointment;
        this.donation = donation;
    }
}
