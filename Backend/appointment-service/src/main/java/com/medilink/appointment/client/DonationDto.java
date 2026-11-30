package com.medilink.appointment.client;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;

/** The fields Appointment needs from the Donation JSON returned by {@code POST /api/donations}. */
@JsonIgnoreProperties(ignoreUnknown = true)
public record DonationDto(String id, Long donorId, Long appointmentId, boolean stockUpdated) {
}
