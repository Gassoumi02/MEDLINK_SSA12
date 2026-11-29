package com.medilink.user.controller;

import com.medilink.user.dto.RegistrationRequest;
import com.medilink.user.dto.RejectRequest;
import com.medilink.user.dto.UserResponse;
import com.medilink.user.service.RegistrationService;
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

@Tag(name = "Registration", description = "Self-registration by role and admin verification of sites")
@RestController
@RequestMapping("/api/users")
@RequiredArgsConstructor
public class RegistrationController {

    private final RegistrationService service;

    @Operation(summary = "Register the logged-in account as a donor, hospital or pharmacy",
            description = "Linked to the token sub, once per account. A donor is ACTIVE at once; a hospital or "
                    + "pharmacy is PENDING_VERIFICATION until an admin approves it.")
    @ApiResponse(responseCode = "201", description = "Profile created")
    @ApiResponse(responseCode = "400", description = "Invalid data (e.g. hospital without licence number)")
    @ApiResponse(responseCode = "403", description = "Role ADMIN cannot be self-registered")
    @ApiResponse(responseCode = "409", description = "This account already has a profile, or email already used")
    @PostMapping("/registrations")
    public ResponseEntity<UserResponse> register(@Valid @RequestBody RegistrationRequest request) {
        UserResponse created = service.register(request);
        URI location = ServletUriComponentsBuilder.fromCurrentContextPath()
                .path("/api/users/{id}").buildAndExpand(created.id()).toUri();
        return ResponseEntity.created(location).body(created);
    }

    @Operation(summary = "Hospitals and pharmacies waiting for verification, oldest first (admin)")
    @GetMapping("/pending")
    public List<UserResponse> pending() {
        return service.pending();
    }

    @Operation(summary = "Approve a pending site (admin)",
            description = "Adds the realm role hospital|pharmacy in Keycloak and removes donor, then sets ACTIVE.")
    @ApiResponse(responseCode = "409", description = "The user is not PENDING_VERIFICATION")
    @ApiResponse(responseCode = "503", description = "Keycloak unavailable; the status is unchanged")
    @PostMapping("/{id}/approve")
    public UserResponse approve(@PathVariable Long id) {
        return service.approve(id);
    }

    @Operation(summary = "Reject a pending site with a reason (admin)")
    @ApiResponse(responseCode = "409", description = "The user is not PENDING_VERIFICATION")
    @PostMapping("/{id}/reject")
    public UserResponse reject(@PathVariable Long id, @Valid @RequestBody RejectRequest request) {
        return service.reject(id, request);
    }
}
