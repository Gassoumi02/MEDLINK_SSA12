package com.medilink.user.dto;

import com.medilink.user.model.BloodGroup;
import com.medilink.user.model.Role;
import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.*;

@Schema(description = "Data to create or update a user")
public record UserRequest(
        String keycloakId,

        @NotBlank @Size(max = 100)
        @Schema(example = "Amira") String firstName,

        @NotBlank @Size(max = 100)
        @Schema(example = "Trabelsi") String lastName,

        @NotBlank @Email
        @Schema(example = "amira.trabelsi@example.com") String email,

        @Size(max = 30)
        @Schema(example = "+216 20 123 456") String phone,

        @NotNull
        @Schema(example = "DONOR") Role role,

        @Schema(description = "Required for donors", example = "O-", type = "string",
                allowableValues = {"A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"})
        BloodGroup bloodGroup,

        @DecimalMin("-90.0") @DecimalMax("90.0")
        @Schema(description = "Required for donors, hospitals and pharmacies", example = "36.8065")
        Double latitude,

        @DecimalMin("-180.0") @DecimalMax("180.0")
        @Schema(description = "Required for donors, hospitals and pharmacies", example = "10.1815")
        Double longitude,

        @Size(max = 255) String address,

        @Size(max = 100) @Schema(example = "Tunis") String city,

        @Size(max = 150)
        @Schema(description = "Required for hospitals and pharmacies", example = "Hôpital Charles Nicolle")
        String siteName
) {
}
