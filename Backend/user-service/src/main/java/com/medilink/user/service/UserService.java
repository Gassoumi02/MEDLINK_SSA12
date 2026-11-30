package com.medilink.user.service;

import com.medilink.user.dto.*;
import com.medilink.user.exception.DuplicateEmailException;
import com.medilink.user.exception.InvalidUserException;
import com.medilink.user.exception.UserNotFoundException;
import com.medilink.user.mapper.UserMapper;
import com.medilink.user.model.BloodGroup;
import com.medilink.user.model.Role;
import com.medilink.user.model.User;
import com.medilink.user.repository.UserRepository;
import com.medilink.user.security.AccessGuard;
import lombok.RequiredArgsConstructor;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.Arrays;
import java.util.Collection;
import java.util.List;

@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class UserService {

    private final UserRepository repository;
    private final AccessGuard accessGuard;

    @Transactional
    public UserResponse create(UserRequest request) {
        validateRoleFields(request);
        if (!accessGuard.isAdmin() && request.role() == Role.ADMIN) {
            throw new AccessDeniedException("Only an admin can create an admin account");
        }
        if (repository.existsByEmailIgnoreCase(normalize(request.email()))) {
            throw new DuplicateEmailException(request.email());
        }
        User user = UserMapper.toEntity(request);
        // A non-admin creates his own profile: link it to his Keycloak account.
        if (!accessGuard.isAdmin()) {
            accessGuard.currentSubject().ifPresent(user::setKeycloakId);
        }
        return UserMapper.toResponse(repository.save(user));
    }

    public UserResponse getById(Long id) {
        return UserMapper.toResponse(find(id));
    }

    public UserResponse getByKeycloakId(String keycloakId) {
        return repository.findByKeycloakId(keycloakId)
                .map(UserMapper::toResponse)
                .orElseThrow(() -> new UserNotFoundException("No user linked to this account yet"));
    }

    public List<UserResponse> list(Role role) {
        List<User> users = role == null ? repository.findByActiveTrue() : repository.findByRoleAndActiveTrue(role);
        return users.stream().map(UserMapper::toResponse).toList();
    }

    /** Active (and verified) donors, optionally restricted to some blood groups. Used by Matching. */
    public List<DonorResponse> findDonors(Collection<BloodGroup> bloodGroups) {
        List<User> donors = (bloodGroups == null || bloodGroups.isEmpty())
                ? repository.findByRoleAndActiveTrue(Role.DONOR)
                : repository.findByRoleAndBloodGroupInAndActiveTrue(Role.DONOR, bloodGroups);
        return donors.stream()
                .filter(User::isVerified)
                .filter(u -> u.getLatitude() != null && u.getLongitude() != null)
                .map(UserMapper::toDonor)
                .toList();
    }

    /** Does an active, verified hospital or pharmacy exist with this id? Used by Request. A pending site is "not found". */
    public SiteCheckResponse checkSite(Long id) {
        return repository.findById(id)
                .filter(User::isActive)
                .filter(User::isVerified)
                .filter(u -> u.getRole().isSite())
                .map(UserMapper::toSiteCheck)
                .orElseGet(() -> SiteCheckResponse.notFound(id));
    }

    @Transactional
    public UserResponse update(Long id, UserRequest request) {
        User user = find(id);
        accessGuard.checkOwnerOrAdmin(user);
        validateRoleFields(request);
        if (!accessGuard.isAdmin() && request.role() != user.getRole()) {
            throw new AccessDeniedException("Only an admin can change a user's role");
        }
        String email = normalize(request.email());
        if (!user.getEmail().equalsIgnoreCase(email) && repository.existsByEmailIgnoreCase(email)) {
            throw new DuplicateEmailException(request.email());
        }
        String keycloakId = user.getKeycloakId();
        UserMapper.apply(request, user);
        if (!accessGuard.isAdmin()) {
            user.setKeycloakId(keycloakId); // a user cannot re-link his profile
        }
        return UserMapper.toResponse(user);
    }

    @Transactional
    public UserResponse updateLocation(Long id, LocationRequest location) {
        User user = find(id);
        accessGuard.checkOwnerOrAdmin(user);
        user.setLatitude(location.latitude());
        user.setLongitude(location.longitude());
        return UserMapper.toResponse(user);
    }

    /** Soft delete: the user stays in the database (donation history) but is no longer active. */
    @Transactional
    public void deactivate(Long id) {
        User user = find(id);
        user.setActive(false);
    }

    private static String normalize(String email) {
        return email.trim().toLowerCase();
    }

    private User find(Long id) {
        return repository.findById(id).orElseThrow(() -> UserNotFoundException.byId(id));
    }

    static void validateRoleFields(UserRequest r) {
        if (r.role() == Role.DONOR && r.bloodGroup() == null) {
            throw new InvalidUserException("A donor must have a blood group");
        }
        if (r.role() != Role.DONOR && r.bloodGroup() != null) {
            throw new InvalidUserException("Only donors have a blood group");
        }
        if (r.role().isSite() && (r.siteName() == null || r.siteName().isBlank())) {
            throw new InvalidUserException("A " + r.role().name().toLowerCase() + " must have a site name");
        }
        if ((r.role() == Role.DONOR || r.role().isSite())
                && (r.latitude() == null || r.longitude() == null)) {
            throw new InvalidUserException("A " + r.role().name().toLowerCase()
                    + " must have a latitude and a longitude");
        }
    }

    public static List<BloodGroup> parseBloodGroups(List<String> raw) {
        if (raw == null) {
            return List.of();
        }
        return raw.stream()
                .flatMap(s -> Arrays.stream(s.split(",")))
                // an unencoded "+" in a query string arrives as a space (then trimmed by
                // Spring's list binding): a bare "O" or "O " means "O+"
                .map(s -> s.replaceAll("(?i)^\\s*(AB|A|B|O)\\s*$", "$1+"))
                .map(String::trim)
                .filter(s -> !s.isEmpty())
                .map(BloodGroup::fromString)
                .distinct()
                .toList();
    }
}
