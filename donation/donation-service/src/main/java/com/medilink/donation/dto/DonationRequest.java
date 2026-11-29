package com.medilink.donation.dto;

import com.medilink.donation.model.BloodGroup;
import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.Size;

import java.time.Instant;

/** Body of POST /api/donations. quantity defaults to 1, donatedAt to now. */
public record DonationRequest(
        @Schema(example = "5") @NotNull @Positive Long donorId,
        @Schema(example = "2") @NotNull @Positive Long siteId,
        @Schema(example = "O-") @NotNull BloodGroup bloodGroup,
        @Schema(example = "1") @Min(1) @Max(10) Integer quantity,
        @Schema(example = "demo-o-neg-charles-nicolle") @Size(max = 100) String requestId,
        @Schema(example = "1") @Positive Long appointmentId,
        @Schema(example = "2026-11-23T09:30:00Z") Instant donatedAt,
        @Size(max = 1000) String notes) {
}
