package com.medilink.appointment.controller;

import com.medilink.appointment.dto.AppointmentRequest;
import com.medilink.appointment.dto.AppointmentResponse;
import com.medilink.appointment.dto.CompleteRequest;
import com.medilink.appointment.dto.CompletionResponse;
import com.medilink.appointment.dto.SlotResponse;
import com.medilink.appointment.service.AppointmentCompletionService;
import com.medilink.appointment.service.AppointmentService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.servlet.support.ServletUriComponentsBuilder;

import java.net.URI;
import java.time.LocalDate;
import java.util.List;

@Tag(name = "Appointment", description = "Donation slots booked by donors notified by Matching")
@RestController
@RequestMapping("/api/appointments")
@RequiredArgsConstructor
public class AppointmentController {

    private final AppointmentService service;
    private final AppointmentCompletionService completion;

    @Operation(summary = "Book a 30-minute donation slot (donor, admin)",
            description = "slotStart must be in the future, on a 30-minute boundary, between 08:00 and 15:30. "
                    + "Matching must confirm the donor was notified for the request.")
    @ApiResponse(responseCode = "201", description = "Appointment booked")
    @ApiResponse(responseCode = "400", description = "Invalid body or slot")
    @ApiResponse(responseCode = "409", description = "Donor not notified, duplicate booking or slot full")
    @ApiResponse(responseCode = "403", description = "A donor booking for another donor id")
    @ApiResponse(responseCode = "503", description = "Matching unavailable (fallback): booking refused, or User unavailable for the ownership check")
    @PostMapping
    public ResponseEntity<AppointmentResponse> book(@Valid @RequestBody AppointmentRequest request) {
        AppointmentResponse created = service.book(request);
        URI location = ServletUriComponentsBuilder.fromCurrentRequest()
                .path("/{id}").buildAndExpand(created.id()).toUri();
        return ResponseEntity.created(location).body(created);
    }

    @Operation(summary = "Get an appointment by id")
    @ApiResponse(responseCode = "404", description = "Appointment not found")
    @GetMapping("/{id}")
    public AppointmentResponse getById(@PathVariable Long id) {
        return service.getById(id);
    }

    @Operation(summary = "Appointments of a donor, newest first",
            description = "A donor can only read his own list (403 otherwise, 503 if User is down).")
    @GetMapping("/donor/{donorId}")
    public List<AppointmentResponse> byDonor(@PathVariable Long donorId) {
        return service.byDonor(donorId);
    }

    @Operation(summary = "Appointments of a site, optionally for one day (hospital, pharmacy, admin)")
    @GetMapping("/site/{siteId}")
    public List<AppointmentResponse> bySite(
            @PathVariable Long siteId,
            @Parameter(description = "Day, e.g. 2026-11-24") @RequestParam(required = false)
            @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate date) {
        return service.bySite(siteId, date);
    }

    @Operation(summary = "The day's 30-minute slots of a site (08:00-16:00) with places left",
            description = "Without date, today. Past slots have remaining = 0.")
    @GetMapping("/site/{siteId}/slots")
    public List<SlotResponse> slots(
            @PathVariable Long siteId,
            @Parameter(description = "Day, e.g. 2026-11-24") @RequestParam(required = false)
            @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate date) {
        return service.slots(siteId, date);
    }

    @Operation(summary = "Cancel a booked appointment (donor, admin)",
            description = "A donor can only cancel his own appointment (403 otherwise, 503 if User is down).")
    @ApiResponse(responseCode = "409", description = "Appointment is not BOOKED")
    @PatchMapping("/{id}/cancel")
    public AppointmentResponse cancel(@PathVariable Long id) {
        return service.cancel(id);
    }

    @Operation(summary = "Mark a booked appointment as completed (hospital, admin)",
            description = "Optional body {\"recordDonation\":true,\"quantity\":1}: after completing, reads the donor's "
                    + "blood group from User and records the donation in Donation. The appointment is COMPLETED "
                    + "in every case; the response's \"donation\" object says whether the donation was recorded "
                    + "(recorded:false with a reason when the donor isn't eligible or a service is down). "
                    + "No body or recordDonation=false: only the status changes, no remote call.")
    @ApiResponse(responseCode = "404", description = "Appointment not found")
    @ApiResponse(responseCode = "409", description = "Appointment is not BOOKED")
    @PatchMapping("/{id}/complete")
    public CompletionResponse complete(@PathVariable Long id,
                                       @Valid @RequestBody(required = false) CompleteRequest body) {
        return completion.complete(id, body);
    }

    @Operation(summary = "Mark a booked appointment as no-show (hospital, admin)")
    @ApiResponse(responseCode = "409", description = "Appointment is not BOOKED")
    @PatchMapping("/{id}/no-show")
    public AppointmentResponse noShow(@PathVariable Long id) {
        return service.noShow(id);
    }
}
