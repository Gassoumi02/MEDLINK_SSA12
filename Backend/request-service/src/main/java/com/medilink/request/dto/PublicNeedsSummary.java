package com.medilink.request.dto;

import com.medilink.request.model.BloodGroup;
import com.medilink.request.model.Urgency;
import io.swagger.v3.oas.annotations.media.Schema;

import java.time.Instant;
import java.util.List;
import java.util.Map;

/**
 * Public, anonymised view of the OPEN blood needs (welcome page, no token).
 * Only the public institution's name and position, and per need the group, urgency and units.
 * Never ids, site ids, notes, deadlines or contacts.
 */
@Schema(description = "Anonymised summary of the OPEN blood needs that have a verified position")
public record PublicNeedsSummary(
        @Schema(description = "When this summary was computed (cached 10 s)", example = "2026-11-29T10:00:00Z")
        Instant updatedAt,
        @Schema(description = "Number of OPEN needs listed", example = "4")
        int openNeeds,
        @Schema(description = "Number of OPEN needs per blood group", example = "{\"O-\":2,\"A+\":1,\"B+\":1}")
        Map<String, Integer> byBloodGroup,
        @Schema(description = "Sites with at least one OPEN need, most urgent first, then most units")
        List<Site> hospitals) {

    @Schema(name = "PublicNeedsSite", description = "A hospital or pharmacy (public institution)")
    public record Site(
            @Schema(example = "Hôpital Charles Nicolle") String siteName,
            @Schema(example = "36.8024") double latitude,
            @Schema(example = "10.1625") double longitude,
            @Schema(description = "CRITICAL first, then most units") List<Need> needs) {
    }

    @Schema(name = "PublicNeed")
    public record Need(
            @Schema(example = "O-") BloodGroup bloodGroup,
            @Schema(example = "CRITICAL") Urgency urgency,
            @Schema(example = "4") int units) {
    }
}
