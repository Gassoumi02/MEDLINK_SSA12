package com.medilink.matching.client;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;

/** The fields Matching needs from User {@code GET /api/users/me}. */
@JsonIgnoreProperties(ignoreUnknown = true)
public record UserDto(Long id, String keycloakId, String role) {
}
