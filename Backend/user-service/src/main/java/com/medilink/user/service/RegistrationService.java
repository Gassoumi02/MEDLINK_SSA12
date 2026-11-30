package com.medilink.user.service;

import com.medilink.user.dto.RegistrationRequest;
import com.medilink.user.dto.RejectRequest;
import com.medilink.user.dto.UserResponse;
import com.medilink.user.exception.AlreadyRegisteredException;
import com.medilink.user.exception.DuplicateEmailException;
import com.medilink.user.exception.InvalidStatusException;
import com.medilink.user.exception.InvalidUserException;
import com.medilink.user.exception.KeycloakUnavailableException;
import com.medilink.user.exception.UserNotFoundException;
import com.medilink.user.keycloak.KeycloakAdminClient;
import com.medilink.user.mapper.UserMapper;
import com.medilink.user.model.Role;
import com.medilink.user.model.User;
import com.medilink.user.model.UserStatus;
import com.medilink.user.repository.UserRepository;
import com.medilink.user.security.AccessGuard;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;

import java.time.Instant;
import java.util.List;

/**
 * Self-registration by role and admin verification of hospitals and pharmacies.
 * <ul>
 *   <li>DONOR: ACTIVE at once (Keycloak already gives every new account the default realm role donor).</li>
 *   <li>HOSPITAL / PHARMACY: PENDING_VERIFICATION, and the default donor role is removed in Keycloak so a
 *       pending site cannot act as a donor. If Keycloak is down the profile is still saved and flagged
 *       {@code keycloakSyncPending}; the admin approve re-applies the role changes.</li>
 *   <li>Approve: Keycloak first (add hospital|pharmacy, remove donor), then status ACTIVE. Keycloak down: 503
 *       and the status is unchanged.</li>
 *   <li>Reject: status REJECTED with a reason; no Keycloak call (the account keeps no role).</li>
 * </ul>
 * Methods are not wrapped in one transaction on purpose: the profile is committed before Keycloak is called
 * (registration), and nothing is written before Keycloak succeeds (approve).
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class RegistrationService {

    static final String DONOR_ROLE = "donor";
    /**
     * New Keycloak accounts get donor through this composite default role, not as a direct mapping,
     * so a site must lose both to stop acting as a donor.
     */
    static final String DEFAULT_ROLES = "default-roles-medilink";

    private final UserRepository repository;
    private final AccessGuard accessGuard;
    private final KeycloakAdminClient keycloak;

    public UserResponse register(RegistrationRequest request) {
        if (request.role() == Role.ADMIN) {
            throw new AccessDeniedException("Admin accounts cannot be self-registered");
        }
        String licenseNumber = blankToNull(request.licenseNumber());
        if (request.role().isSite() && licenseNumber == null) {
            throw new InvalidUserException("A " + roleName(request.role()) + " must have a licence number");
        }
        if (!request.role().isSite() && licenseNumber != null) {
            throw new InvalidUserException("Only hospitals and pharmacies have a licence number");
        }
        String sub = accessGuard.currentSubject().orElse(null);
        UserService.validateRoleFields(request.toUserRequest(sub));
        if (sub != null && repository.existsByKeycloakId(sub)) {
            throw new AlreadyRegisteredException();
        }
        if (repository.existsByEmailIgnoreCase(request.email().trim().toLowerCase())) {
            throw new DuplicateEmailException(request.email());
        }

        User user = UserMapper.toEntity(request.toUserRequest(sub));
        user.setLicenseNumber(licenseNumber);
        user.setStatus(request.role().isSite() ? UserStatus.PENDING_VERIFICATION : UserStatus.ACTIVE);
        user = repository.save(user);

        if (request.role().isSite()) {
            if (sub == null) {
                log.warn("Site {} registered without a token subject: no Keycloak role to remove", user.getId());
            } else {
                try {
                    dropDonorRoles(sub);
                } catch (KeycloakUnavailableException ex) {
                    log.warn("Site {} saved as pending, but its donor role is still in Keycloak "
                            + "(fixed on approve): {}", user.getId(), ex.getMessage());
                    user.setKeycloakSyncPending(true);
                    user = repository.save(user);
                }
            }
        }
        return UserMapper.toResponse(user);
    }

    /** Sites waiting for verification, oldest first. */
    public List<UserResponse> pending() {
        return repository.findByStatusAndActiveTrueOrderByCreatedAtAscIdAsc(UserStatus.PENDING_VERIFICATION)
                .stream().map(UserMapper::toResponse).toList();
    }

    public UserResponse approve(Long id) {
        User user = findPending(id);
        if (user.getKeycloakId() == null) {
            log.warn("Site {} has no Keycloak account: approved without a role change", id);
        } else {
            // Keycloak first: if it fails, nothing is written here (503, still pending).
            keycloak.addRealmRole(user.getKeycloakId(), roleName(user.getRole()));
            dropDonorRoles(user.getKeycloakId());
        }
        user.setStatus(UserStatus.ACTIVE);
        user.setVerifiedAt(Instant.now());
        user.setVerifiedBy(accessGuard.currentUsername().orElse("system"));
        user.setRejectionReason(null);
        user.setKeycloakSyncPending(false);
        return UserMapper.toResponse(repository.save(user));
    }

    public UserResponse reject(Long id, RejectRequest request) {
        User user = findPending(id);
        user.setStatus(UserStatus.REJECTED);
        user.setRejectionReason(request.reason().trim());
        return UserMapper.toResponse(repository.save(user));
    }

    /** Removes donor both as a direct mapping and through the default-roles composite (no-op if absent). */
    private void dropDonorRoles(String keycloakId) {
        keycloak.removeRealmRole(keycloakId, DEFAULT_ROLES);
        keycloak.removeRealmRole(keycloakId, DONOR_ROLE);
    }

    private User findPending(Long id) {
        User user = repository.findById(id).orElseThrow(() -> UserNotFoundException.byId(id));
        if (user.getStatus() != UserStatus.PENDING_VERIFICATION) {
            throw new InvalidStatusException(id, user.getStatus());
        }
        return user;
    }

    private static String roleName(Role role) {
        return role.name().toLowerCase();
    }

    private static String blankToNull(String s) {
        return (s == null || s.isBlank()) ? null : s.trim();
    }
}
