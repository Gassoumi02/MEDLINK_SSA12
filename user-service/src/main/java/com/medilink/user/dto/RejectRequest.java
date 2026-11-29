package com.medilink.user.dto;

import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record RejectRequest(
        @NotBlank @Size(min = 3, max = 300)
        @Schema(example = "The licence number does not match the Ministry of Health register")
        String reason
) {
}
