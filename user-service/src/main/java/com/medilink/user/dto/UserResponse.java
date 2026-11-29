package com.medilink.user.dto;

import com.medilink.user.model.BloodGroup;
import com.medilink.user.model.Role;
import com.medilink.user.model.UserStatus;

import java.time.Instant;

/**
 * A user profile. {@code status} tells the app whether a site still waits for admin verification.
 */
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
        UserStatus status,
        String licenseNumber,
        String rejectionReason,
        Instant verifiedAt,
        String verifiedBy,
        boolean keycloakSyncPending,
        Instant createdAt,
        Instant updatedAt
) {
    /** Pre-verification shape (status ACTIVE, no verification data). */
    public UserResponse(Long id, String keycloakId, String firstName, String lastName, String email, String phone,
                        Role role, BloodGroup bloodGroup, Double latitude, Double longitude, String address,
                        String city, String siteName, boolean active, Instant createdAt, Instant updatedAt) {
        this(id, keycloakId, firstName, lastName, email, phone, role, bloodGroup, latitude, longitude, address,
                city, siteName, active, UserStatus.ACTIVE, null, null, null, null, false, createdAt, updatedAt);
    }
}
