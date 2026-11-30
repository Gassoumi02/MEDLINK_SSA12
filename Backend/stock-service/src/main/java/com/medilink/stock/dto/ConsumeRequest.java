package com.medilink.stock.dto;

import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;

public record ConsumeRequest(@NotNull @Min(1) @Schema(example = "1") Integer quantity) {
}
