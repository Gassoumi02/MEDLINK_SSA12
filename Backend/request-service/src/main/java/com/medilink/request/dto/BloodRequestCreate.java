package com.medilink.request.dto;

import com.medilink.request.model.BloodGroup;
import com.medilink.request.model.Urgency;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.Size;

import java.time.Instant;

/** Body of POST /api/requests. bloodGroup is a label ("O-", "AB+", ...). */
public record BloodRequestCreate(
        @NotNull @Positive Long siteId,
        @NotNull BloodGroup bloodGroup,
        @NotNull @Min(1) Integer quantity,
        @NotNull Urgency urgency,
        @Size(max = 1000) String notes,
        Instant neededBy
) {
}
