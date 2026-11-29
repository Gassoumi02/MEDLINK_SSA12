package com.medilink.donation.controller;

import com.medilink.donation.dto.DonationRequest;
import com.medilink.donation.dto.DonationResponse;
import com.medilink.donation.dto.EligibilityResponse;
import com.medilink.donation.dto.SiteStatsResponse;
import com.medilink.donation.model.BloodGroup;
import com.medilink.donation.security.AccessGuard;
import com.medilink.donation.service.DonationService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.servlet.support.ServletUriComponentsBuilder;

import java.net.URI;
import java.time.LocalDate;
import java.util.List;

@Tag(name = "Donation", description = "Donations, donor eligibility, stock update, search and statistics")
@RestController
@RequestMapping("/api/donations")
@RequiredArgsConstructor
public class DonationController {

    private final DonationService service;
    private final AccessGuard accessGuard;

    @Operation(summary = "Record a donation (hospital, admin) and update the blood stock",
            description = "Rejected with 409 if the donor gave blood less than 56 days before "
                    + "(medilink.donation.min-days-between). If Stock is unavailable the donation is still saved "
                    + "with stockUpdated=false and a background job retries the stock update.")
    @ApiResponse(responseCode = "201", description = "Donation saved (check stockUpdated)")
    @ApiResponse(responseCode = "400", description = "Invalid data")
    @ApiResponse(responseCode = "409", description = "Donor not eligible yet")
    @PostMapping
    public ResponseEntity<DonationResponse> create(@Valid @RequestBody DonationRequest request) {
        DonationResponse created = service.record(request, accessGuard.currentUserLabel());
        URI location = ServletUriComponentsBuilder.fromCurrentRequest()
                .path("/{id}").buildAndExpand(created.id()).toUri();
        return ResponseEntity.created(location).body(created);
    }

    @Operation(summary = "Can this donor give blood today? (used by Matching)",
            description = "Dates are yyyy-MM-dd; both null if the donor never gave blood (then eligible).")
    @GetMapping("/donor/{donorId}/eligibility")
    public EligibilityResponse eligibility(@PathVariable Long donorId) {
        return service.eligibility(donorId);
    }

    @Operation(summary = "Donation history of a donor, newest first")
    @GetMapping("/donor/{donorId}")
    public List<DonationResponse> byDonor(@PathVariable Long donorId) {
        return service.byDonor(donorId);
    }

    @Operation(summary = "Donations received by a site, newest first (hospital, pharmacy, admin)")
    @GetMapping("/site/{siteId}")
    public List<DonationResponse> bySite(@PathVariable Long siteId) {
        return service.bySite(siteId);
    }

    @Operation(summary = "Search donations (hospital, admin)",
            description = "Every parameter is optional; from/to are days (yyyy-MM-dd), both inclusive. "
                    + "Newest first, at most 'size' results (default 100, max 1000).")
    @GetMapping("/search")
    public List<DonationResponse> search(
            @Parameter(description = "Blood group, e.g. O- (encode + as %2B)") @RequestParam(required = false) String bloodGroup,
            @RequestParam(required = false) Long siteId,
            @RequestParam(required = false) Long donorId,
            @Parameter(example = "2026-01-01") @RequestParam(required = false)
            @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
            @Parameter(example = "2026-12-31") @RequestParam(required = false)
            @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to,
            @RequestParam(defaultValue = "100") int size) {
        return service.search(parseBloodGroup(bloodGroup), siteId, donorId, from, to, size);
    }

    @Operation(summary = "Number of donations of a site per blood group (hospital, admin)")
    @GetMapping("/stats/site/{siteId}")
    public SiteStatsResponse stats(@PathVariable Long siteId) {
        return service.stats(siteId);
    }

    @Operation(summary = "Get a donation by id")
    @ApiResponse(responseCode = "404", description = "Donation not found")
    @GetMapping("/{id}")
    public DonationResponse getById(@PathVariable String id) {
        return service.getById(id);
    }

    /** "O+" sent unencoded in a URL arrives as "O " (the + becomes a space). */
    static BloodGroup parseBloodGroup(String value) {
        if (value == null || value.isBlank()) {
            return null;
        }
        String v = value.endsWith(" ") ? value.trim() + "+" : value;
        return BloodGroup.fromString(v);
    }
}
