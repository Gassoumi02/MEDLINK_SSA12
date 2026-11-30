package com.medilink.appointment.dto;

import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.time.LocalDateTime;

public record AppointmentRequest(
        @NotNull Long donorId,
        @NotBlank @Size(max = 64) String requestId,
        @NotNull Long siteId,
        @Schema(example = "2026-11-24T09:30:00",
                description = "Local time, in the future, on a 30-minute boundary, 08:00 to 15:30")
        @NotNull LocalDateTime slotStart,
        @Size(max = 500) String notes) {
}
