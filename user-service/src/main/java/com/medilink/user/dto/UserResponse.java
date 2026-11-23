package com.medilink.user.dto;

import com.medilink.user.model.BloodGroup;
import com.medilink.user.model.Role;

import java.time.Instant;

public record UserResponse(
        Long id,
        String keycloakId,
        String firstName,
        String lastName,
        String email,
        String phone,
        Role role,
        BloodGroup bloodGroup,
        Double latitude,
        Double longitude,
        String address,
        String city,
        String siteName,
        boolean active,
        Instant createdAt,
        Instant updatedAt
) {
}
