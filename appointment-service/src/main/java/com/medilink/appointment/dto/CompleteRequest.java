package com.medilink.appointment.dto;

import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;

/**
 * Optional body of {@code PATCH /api/appointments/{id}/complete}. No body or recordDonation=false:
 * the appointment is only marked COMPLETED (as before).
 */
public record CompleteRequest(
        @Schema(description = "Also record the donation in the Donation service", example = "true")
        Boolean recordDonation,
        @Schema(description = "Units given, 1 to 10 (default 1)", example = "1")
        @Min(1) @Max(10) Integer quantity) {

    public boolean wantsDonation() {
        return Boolean.TRUE.equals(recordDonation);
    }

    public int quantityOrDefault() {
        return quantity == null ? 1 : quantity;
    }
}
