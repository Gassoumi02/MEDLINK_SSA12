package com.medilink.stock.dto;

import com.medilink.stock.model.BloodGroup;
import com.medilink.stock.model.StockType;
import com.medilink.stock.validation.ValidStockItem;
import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.time.LocalDate;

/** Body of POST /api/stocks/surplus. */
@ValidStockItem
public record SurplusRequest(
        @NotNull @Schema(example = "2") Long siteId,
        @Size(max = 200) @Schema(example = "Hôpital Charles Nicolle") String siteName,
        @NotNull @Schema(example = "BLOOD") StockType type,
        @Schema(example = "A+", description = "Required for BLOOD") BloodGroup bloodGroup,
        @Size(max = 200) @Schema(example = "Paracetamol 500mg", description = "Required for MEDICINE")
        String medicineName,
        @NotNull @Min(1) @Schema(example = "3") Integer quantity,
        @Size(max = 30) @Schema(example = "units", description = "Default: units (BLOOD), boxes (MEDICINE)")
        String unit,
        @Schema(example = "2026-12-31") LocalDate expiresAt) {
}
