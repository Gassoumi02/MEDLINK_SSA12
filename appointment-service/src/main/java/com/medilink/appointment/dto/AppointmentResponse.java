package com.medilink.appointment.dto;

import com.fasterxml.jackson.annotation.JsonFormat;
import com.medilink.appointment.model.AppointmentStatus;

import java.time.Instant;
import java.time.LocalDateTime;

public record AppointmentResponse(
        Long id,
        Long donorId,
        String requestId,
        Long siteId,
        @JsonFormat(pattern = "yyyy-MM-dd'T'HH:mm:ss") LocalDateTime slotStart,
        @JsonFormat(pattern = "yyyy-MM-dd'T'HH:mm:ss") LocalDateTime slotEnd,
        AppointmentStatus status,
        String notes,
        Instant createdAt,
        Instant updatedAt) {
}
