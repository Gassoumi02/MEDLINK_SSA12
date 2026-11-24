package com.medilink.appointment.client;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;

/** The fields Appointment needs from User {@code GET /api/users/me} and {@code GET /api/users/{id}}. */
@JsonIgnoreProperties(ignoreUnknown = true)
public record UserDto(Long id, String keycloakId, String role, String bloodGroup) {
}
