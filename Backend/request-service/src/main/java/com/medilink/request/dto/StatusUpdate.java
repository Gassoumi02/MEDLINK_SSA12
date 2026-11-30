package com.medilink.request.dto;

import com.medilink.request.model.RequestStatus;
import jakarta.validation.constraints.NotNull;

/** Body of PATCH /api/requests/{id}/status. */
public record StatusUpdate(@NotNull RequestStatus status) {
}
