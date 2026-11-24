package com.medilink.request.controller;

import com.medilink.request.dto.BloodRequestCreate;
import com.medilink.request.dto.BloodRequestResponse;
import com.medilink.request.dto.StatusUpdate;
import com.medilink.request.service.BloodRequestService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.servlet.support.ServletUriComponentsBuilder;

import java.net.URI;
import java.util.List;

@Tag(name = "Request", description = "Blood requests published by hospitals and pharmacies")
@RestController
@RequestMapping("/api/requests")
@RequiredArgsConstructor
public class BloodRequestController {

    private final BloodRequestService service;

    @Operation(summary = "Publish a blood request (hospital, pharmacy, admin)",
            description = "The site is checked with the User service: OPEN with the site's position if it exists. "
                    + "If the User service is unavailable the request is still saved, with status TO_VERIFY.")
    @ApiResponse(responseCode = "201", description = "Request created (status OPEN or TO_VERIFY)")
    @ApiResponse(responseCode = "400", description = "Invalid body or unknown site")
    @PostMapping
    public ResponseEntity<BloodRequestResponse> create(@Valid @RequestBody BloodRequestCreate request) {
        BloodRequestResponse created = service.create(request);
        URI location = ServletUriComponentsBuilder.fromCurrentRequest()
                .path("/{id}").buildAndExpand(created.id()).toUri();
        return ResponseEntity.created(location).body(created);
    }

    @Operation(summary = "OPEN requests, CRITICAL > HIGH > NORMAL, then oldest first")
    @GetMapping("/urgent")
    public List<BloodRequestResponse> urgent() {
        return service.urgent();
    }

    @Operation(summary = "Get a request by id (used by Matching)")
    @ApiResponse(responseCode = "404", description = "Request not found")
    @GetMapping("/{id}")
    public BloodRequestResponse getById(@PathVariable String id) {
        return service.getById(id);
    }

    @Operation(summary = "All requests of a site, newest first")
    @GetMapping("/site/{siteId}")
    public List<BloodRequestResponse> bySite(@PathVariable Long siteId) {
        return service.bySite(siteId);
    }

    @Operation(summary = "Change the status of a request (hospital, pharmacy, admin)")
    @ApiResponse(responseCode = "404", description = "Request not found")
    @ApiResponse(responseCode = "409", description = "OPEN asked for a request whose site is not verified")
    @PatchMapping("/{id}/status")
    public BloodRequestResponse updateStatus(@PathVariable String id, @Valid @RequestBody StatusUpdate body) {
        return service.updateStatus(id, body.status());
    }

    @Operation(summary = "Re-check a TO_VERIFY request against the User service (hospital, pharmacy, admin)",
            description = "Site exists -> OPEN with position; unknown site -> CANCELLED; "
                    + "User service still unavailable -> stays TO_VERIFY and 503.")
    @ApiResponse(responseCode = "409", description = "Request is not TO_VERIFY")
    @ApiResponse(responseCode = "503", description = "User service still unavailable")
    @PostMapping("/{id}/verify")
    public BloodRequestResponse verify(@PathVariable String id) {
        return service.verify(id);
    }
}
