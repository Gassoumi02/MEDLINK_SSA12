package com.medilink.matching.controller;

import com.medilink.matching.dto.NotifiedResponse;
import com.medilink.matching.model.Alert;
import com.medilink.matching.model.MatchResult;
import com.medilink.matching.security.AccessGuard;
import com.medilink.matching.security.OwnershipGuard;
import com.medilink.matching.service.MatchingService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@RestController
@RequestMapping("/api/matching")
@RequiredArgsConstructor
@Tag(name = "Matching", description = "Compatible, eligible donors nearest first, and in-app alerts")
public class MatchingController {

    private final MatchingService service;
    private final AccessGuard guard;
    private final OwnershipGuard ownership;

    @PostMapping("/{requestId}")
    @Operation(summary = "Match donors for a blood request (hospital, pharmacy, admin)",
            description = "404 unknown request, 409 not OPEN or no position, 503 Request or User down. "
                    + "Donation down: empty donors and a warning. Idempotent alerts.")
    public MatchResult match(@PathVariable String requestId,
                             @RequestParam(defaultValue = "10") int limit) {
        guard.checkCanMatch();
        return service.match(requestId, limit);
    }

    @GetMapping("/{requestId}/donors")
    @Operation(summary = "Latest stored match result of a request (404 if never matched)")
    public MatchResult donors(@PathVariable String requestId) {
        return service.getResult(requestId);
    }

    @GetMapping("/{requestId}/donors/{donorId}/notified")
    @Operation(summary = "Was this donor alerted for this request? Used by Appointment, always 200")
    public NotifiedResponse notified(@PathVariable String requestId, @PathVariable Long donorId) {
        return service.notified(requestId, donorId);
    }

    @GetMapping("/donor/{donorId}/alerts")
    @Operation(summary = "Alerts of a donor, newest first (empty list if none)",
            description = "A donor can only read his own alerts (403 otherwise, 503 if User is down).")
    public List<Alert> alerts(@PathVariable Long donorId) {
        ownership.checkOwnDonor(donorId);
        return service.alerts(donorId);
    }

    @PatchMapping("/donor/{donorId}/alerts/{alertId}/read")
    @Operation(summary = "Mark an alert read (404 if the donor has no such alert)",
            description = "A donor can only mark his own alerts (403 otherwise, 503 if User is down).")
    public Alert markRead(@PathVariable Long donorId, @PathVariable String alertId) {
        ownership.checkOwnDonor(donorId);
        return service.markRead(donorId, alertId);
    }
}
