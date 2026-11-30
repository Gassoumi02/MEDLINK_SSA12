package com.medilink.user.dto;

import com.medilink.user.model.BloodGroup;
import com.medilink.user.model.Role;
import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.*;

/**
 * Self-registration of the logged-in user. Like {@link UserRequest}, but the Keycloak id always comes from
 * the token, and hospitals / pharmacies give their official licence number.
 */
@Schema(description = "Self-registration of the logged-in user (donor, hospital or pharmacy)")
public record RegistrationRequest(
        @NotBlank @Size(max = 100)
        @Schema(example = "Service") String firstName,

        @NotBlank @Size(max = 100)
        @Schema(example = "Hématologie") String lastName,

        @NotBlank @Email
        @Schema(example = "contact@clinique-lac.tn") String email,

        @Size(max = 30)
        @Schema(example = "+216 71 000 000") String phone,

        @NotNull
        @Schema(example = "HOSPITAL", allowableValues = {"DONOR", "HOSPITAL", "PHARMACY"}) Role role,

        @Schema(description = "Required for donors", example = "O-", type = "string",
                allowableValues = {"A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"})
        BloodGroup bloodGroup,

        @DecimalMin("-90.0") @DecimalMax("90.0")
        @Schema(example = "36.8320") Double latitude,

        @DecimalMin("-180.0") @DecimalMax("180.0")
        @Schema(example = "10.2330") Double longitude,

        @Size(max = 255) @Schema(example = "Rue du Lac Léman, Les Berges du Lac") String address,

        @Size(max = 100) @Schema(example = "Tunis") String city,

        @Size(max = 150)
        @Schema(description = "Required for hospitals and pharmacies", example = "Clinique du Lac")
        String siteName,

        @Size(max = 50)
        @Schema(description = "Official registration / licence number. Required for hospitals and pharmacies",
                example = "MS-TN-2024-0173")
        String licenseNumber
) {
    /** The same data as a {@link UserRequest} linked to {@code keycloakId}, to reuse the role rules. */
    public UserRequest toUserRequest(String keycloakId) {
        return new UserRequest(keycloakId, firstName, lastName, email, phone, role, bloodGroup,
                latitude, longitude, address, city, siteName);
    }
}
