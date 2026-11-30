package com.medilink.user.mapper;

import com.medilink.user.dto.DonorResponse;
import com.medilink.user.dto.SiteCheckResponse;
import com.medilink.user.dto.UserRequest;
import com.medilink.user.dto.UserResponse;
import com.medilink.user.model.User;

public final class UserMapper {

    private UserMapper() {
    }

    public static User toEntity(UserRequest r) {
        User u = new User();
        apply(r, u);
        return u;
    }

    /** Copies every field of the request onto the entity (full update semantics). */
    public static void apply(UserRequest r, User u) {
        u.setKeycloakId(blankToNull(r.keycloakId()));
        u.setFirstName(r.firstName().trim());
        u.setLastName(r.lastName().trim());
        u.setEmail(r.email().trim().toLowerCase());
        u.setPhone(r.phone());
        u.setRole(r.role());
        u.setBloodGroup(r.bloodGroup());
        u.setLatitude(r.latitude());
        u.setLongitude(r.longitude());
        u.setAddress(r.address());
        u.setCity(r.city());
        u.setSiteName(r.siteName());
    }

    public static UserResponse toResponse(User u) {
        return new UserResponse(u.getId(), u.getKeycloakId(), u.getFirstName(), u.getLastName(),
                u.getEmail(), u.getPhone(), u.getRole(), u.getBloodGroup(), u.getLatitude(),
                u.getLongitude(), u.getAddress(), u.getCity(), u.getSiteName(), u.isActive(),
                u.getStatus(), u.getLicenseNumber(), u.getRejectionReason(), u.getVerifiedAt(),
                u.getVerifiedBy(), u.isKeycloakSyncPending(),
                u.getCreatedAt(), u.getUpdatedAt());
    }

    public static DonorResponse toDonor(User u) {
        return new DonorResponse(u.getId(), u.getFirstName(), u.getLastName(), u.getBloodGroup(),
                u.getLatitude(), u.getLongitude(), u.getCity());
    }

    public static SiteCheckResponse toSiteCheck(User u) {
        return new SiteCheckResponse(u.getId(), true, u.getRole(), u.getSiteName(),
                u.getLatitude(), u.getLongitude());
    }

    private static String blankToNull(String s) {
        return (s == null || s.isBlank()) ? null : s.trim();
    }
}
