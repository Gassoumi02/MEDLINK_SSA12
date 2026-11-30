package com.medilink.request.controller;

import com.medilink.request.dto.PublicNeedsSummary;
import com.medilink.request.service.PublicNeedsService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.security.SecurityRequirements;
import io.swagger.v3.oas.annotations.tags.Tag;
import lombok.RequiredArgsConstructor;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@Tag(name = "Public", description = "Anonymised data for the public welcome page (no token)")
@RestController
@RequestMapping("/api/public")
@RequiredArgsConstructor
public class PublicNeedsController {

    private final PublicNeedsService service;

    @Operation(summary = "Live summary of OPEN blood needs (public, anonymised, no token)",
            description = "Only OPEN needs with a verified position, grouped by site: site name and position, "
                    + "then blood group, urgency and units per need. Never ids, notes or contacts. "
                    + "Sites are sorted by their most urgent need, then by total units. "
                    + "Computed at most once every 10 s (in-memory cache); responses carry Cache-Control max-age=10.")
    @ApiResponse(responseCode = "200", description = "Summary (possibly empty)")
    @SecurityRequirements
    @GetMapping("/needs/summary")
    public ResponseEntity<PublicNeedsSummary> summary() {
        return ResponseEntity.ok()
                .cacheControl(CacheControl.maxAge(PublicNeedsService.TTL).cachePublic())
                .body(service.summary());
    }
}
