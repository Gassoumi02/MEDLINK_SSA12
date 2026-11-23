package com.medilink.user.controller;

import com.medilink.user.dto.*;
import com.medilink.user.model.Role;
import com.medilink.user.security.AccessGuard;
import com.medilink.user.service.UserService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.servlet.support.ServletUriComponentsBuilder;

import java.net.URI;
import java.util.List;

@Tag(name = "User", description = "Users, roles, donor blood group and location")
@RestController
@RequestMapping("/api/users")
@RequiredArgsConstructor
public class UserController {

    private final UserService service;
    private final AccessGuard accessGuard;

    @Operation(summary = "Create a user (donor, hospital, pharmacy or admin)")
    @ApiResponse(responseCode = "201", description = "User created")
    @ApiResponse(responseCode = "400", description = "Invalid data (e.g. donor without blood group)")
    @ApiResponse(responseCode = "409", description = "Email already used")
    @PostMapping
    public ResponseEntity<UserResponse> create(@Valid @RequestBody UserRequest request) {
        UserResponse created = service.create(request);
        URI location = ServletUriComponentsBuilder.fromCurrentRequest()
                .path("/{id}").buildAndExpand(created.id()).toUri();
        return ResponseEntity.created(location).body(created);
    }

    @Operation(summary = "Get a user by id")
    @ApiResponse(responseCode = "404", description = "User not found")
    @GetMapping("/{id}")
    public UserResponse getById(@PathVariable Long id) {
        return service.getById(id);
    }

    @Operation(summary = "List active users, optionally filtered by role (admin)")
    @GetMapping
    public List<UserResponse> list(@RequestParam(required = false) Role role) {
        return service.list(role);
    }

    @Operation(summary = "Get the profile of the logged-in user (linked by Keycloak id)")
    @GetMapping("/me")
    public UserResponse me() {
        String sub = accessGuard.currentSubject()
                .orElseThrow(() -> new IllegalArgumentException("No authenticated user in this request"));
        return service.getByKeycloakId(sub);
    }

    @Operation(summary = "Active donors with blood group and position (used by Matching)",
            description = "Filter with bloodGroups=O-,O+ (comma separated or repeated). "
                    + "Without filter, all active donors are returned.")
    @GetMapping("/donors")
    public List<DonorResponse> donors(
            @Parameter(description = "Blood groups, e.g. O-,A+") @RequestParam(required = false) List<String> bloodGroups) {
        return service.findDonors(UserService.parseBloodGroups(bloodGroups));
    }

    @Operation(summary = "Check that a hospital or pharmacy exists (used by Request)",
            description = "Always answers 200; exists=false if the id is unknown, inactive or not a site.")
    @GetMapping("/sites/{id}/exists")
    public SiteCheckResponse siteExists(@PathVariable Long id) {
        return service.checkSite(id);
    }

    @Operation(summary = "Update a user (the user himself or an admin)")
    @PutMapping("/{id}")
    public UserResponse update(@PathVariable Long id, @Valid @RequestBody UserRequest request) {
        return service.update(id, request);
    }

    @Operation(summary = "Update a user's position (the user himself or an admin)")
    @PatchMapping("/{id}/location")
    public UserResponse updateLocation(@PathVariable Long id, @Valid @RequestBody LocationRequest location) {
        return service.updateLocation(id, location);
    }

    @Operation(summary = "Deactivate a user (admin, soft delete)")
    @ApiResponse(responseCode = "204", description = "User deactivated")
    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void delete(@PathVariable Long id) {
        service.deactivate(id);
    }
}
