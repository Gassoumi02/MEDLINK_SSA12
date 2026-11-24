package com.medilink.stock.dto;

import com.medilink.stock.model.BloodGroup;
import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

/** Body of POST /api/stocks/blood/donations, sent (and retried) by the Donation service. */
public record DonationStockRequest(
        @NotBlank @Size(max = 100) @Schema(example = "d-2026-0001") String donationId,
        @NotNull @Schema(example = "2") Long siteId,
        @NotNull @Schema(example = "O-") BloodGroup bloodGroup,
        @NotNull @Min(1) @Schema(example = "1") Integer quantity,
        @Size(max = 200) @Schema(description = "Optional, only used when the site is new") String siteName) {
}
