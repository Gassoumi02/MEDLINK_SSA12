package com.medilink.user.service;

import com.medilink.user.dto.RegistrationRequest;
import com.medilink.user.dto.RejectRequest;
import com.medilink.user.dto.UserResponse;
import com.medilink.user.exception.AlreadyRegisteredException;
import com.medilink.user.exception.InvalidStatusException;
import com.medilink.user.exception.InvalidUserException;
import com.medilink.user.exception.KeycloakUnavailableException;
import com.medilink.user.keycloak.KeycloakAdminClient;
import com.medilink.user.model.BloodGroup;
import com.medilink.user.model.Role;
import com.medilink.user.model.User;
import com.medilink.user.model.UserStatus;
import com.medilink.user.repository.UserRepository;
import com.medilink.user.security.AccessGuard;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InOrder;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.mockito.junit.jupiter.MockitoSettings;
import org.mockito.quality.Strictness;
import org.springframework.security.access.AccessDeniedException;

import java.util.List;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
@MockitoSettings(strictness = Strictness.LENIENT)
class RegistrationServiceTest {

    @Mock UserRepository repository;
    @Mock AccessGuard accessGuard;
    @Mock KeycloakAdminClient keycloak;

    RegistrationService service;

    @BeforeEach
    void setUp() {
        service = new RegistrationService(repository, accessGuard, keycloak);
        when(accessGuard.currentSubject()).thenReturn(Optional.of("kc-sub"));
        when(accessGuard.currentUsername()).thenReturn(Optional.of("admin"));
        when(repository.save(any(User.class))).thenAnswer(inv -> {
            User u = inv.getArgument(0);
            if (u.getId() == null) u.setId(42L);
            return u;
        });
    }

    @Test
    void donorIsActiveAtOnceAndKeycloakIsNotTouched() {
        UserResponse r = service.register(donor());
        assertThat(r.status()).isEqualTo(UserStatus.ACTIVE);
        assertThat(r.keycloakId()).isEqualTo("kc-sub");
        verifyNoInteractions(keycloak);
    }

    @Test
    void hospitalIsPendingAndLosesTheDonorRole() {
        UserResponse r = service.register(hospital("MS-TN-1"));
        assertThat(r.status()).isEqualTo(UserStatus.PENDING_VERIFICATION);
        // donor comes through the default-roles composite: both must go
        verify(keycloak).removeRealmRole("kc-sub", "default-roles-medilink");
        verify(keycloak).removeRealmRole("kc-sub", "donor");
    }

    @Test
    void keycloakDownAtRegistrationStillSavesThePendingSiteAndFlagsIt() {
        doThrow(new KeycloakUnavailableException("down", null)).when(keycloak).removeRealmRole(anyString(), anyString());
        UserResponse r = service.register(hospital("MS-TN-1"));
        assertThat(r.status()).isEqualTo(UserStatus.PENDING_VERIFICATION);
        verify(repository, times(2)).save(argThat(User::isKeycloakSyncPending));
    }

    @Test
    void siteNeedsALicenceAndDonorMustNotHaveOne() {
        assertThatThrownBy(() -> service.register(hospital(" "))).isInstanceOf(InvalidUserException.class)
                .hasMessageContaining("licence");
        RegistrationRequest donorWithLicence = new RegistrationRequest("A", "B", "a@x.tn", null, Role.DONOR,
                BloodGroup.O_NEG, 36.8, 10.18, null, "Tunis", null, "X-1");
        assertThatThrownBy(() -> service.register(donorWithLicence)).isInstanceOf(InvalidUserException.class);
    }

    @Test
    void adminCannotBeSelfRegistered() {
        RegistrationRequest admin = new RegistrationRequest("A", "B", "a@x.tn", null, Role.ADMIN,
                null, null, null, null, null, null, null);
        assertThatThrownBy(() -> service.register(admin)).isInstanceOf(AccessDeniedException.class);
    }

    @Test
    void oneProfilePerAccount() {
        when(repository.existsByKeycloakId("kc-sub")).thenReturn(true);
        assertThatThrownBy(() -> service.register(donor())).isInstanceOf(AlreadyRegisteredException.class);
        verify(repository, never()).save(any());
    }

    @Test
    void approveChangesKeycloakFirstThenActivates() {
        User site = pendingSite();
        when(repository.findById(7L)).thenReturn(Optional.of(site));

        UserResponse r = service.approve(7L);

        InOrder order = inOrder(keycloak, repository);
        order.verify(keycloak).addRealmRole("kc-site", "hospital");
        order.verify(keycloak).removeRealmRole("kc-site", "default-roles-medilink");
        order.verify(keycloak).removeRealmRole("kc-site", "donor");
        order.verify(repository).save(site);
        assertThat(r.status()).isEqualTo(UserStatus.ACTIVE);
        assertThat(site.getVerifiedBy()).isEqualTo("admin");
        assertThat(site.getVerifiedAt()).isNotNull();
    }

    @Test
    void approveWithKeycloakDownLeavesTheSitePending() {
        User site = pendingSite();
        when(repository.findById(7L)).thenReturn(Optional.of(site));
        doThrow(new KeycloakUnavailableException("down", null)).when(keycloak).addRealmRole(anyString(), anyString());

        assertThatThrownBy(() -> service.approve(7L)).isInstanceOf(KeycloakUnavailableException.class);
        assertThat(site.getStatus()).isEqualTo(UserStatus.PENDING_VERIFICATION);
        verify(repository, never()).save(any());
    }

    @Test
    void rejectStoresTheReasonWithoutKeycloak() {
        User site = pendingSite();
        when(repository.findById(7L)).thenReturn(Optional.of(site));
        UserResponse r = service.reject(7L, new RejectRequest("  Licence not in the register  "));
        assertThat(r.status()).isEqualTo(UserStatus.REJECTED);
        assertThat(site.getRejectionReason()).isEqualTo("Licence not in the register");
        verifyNoInteractions(keycloak);
    }

    @Test
    void onlyPendingSitesCanBeApprovedOrRejected() {
        User active = pendingSite();
        active.setStatus(UserStatus.ACTIVE);
        when(repository.findById(7L)).thenReturn(Optional.of(active));
        assertThatThrownBy(() -> service.approve(7L)).isInstanceOf(InvalidStatusException.class);
        assertThatThrownBy(() -> service.reject(7L, new RejectRequest("nope"))).isInstanceOf(InvalidStatusException.class);
    }

    @Test
    void pendingQueueComesFromTheRepository() {
        when(repository.findByStatusAndActiveTrueOrderByCreatedAtAscIdAsc(UserStatus.PENDING_VERIFICATION))
                .thenReturn(List.of(pendingSite()));
        assertThat(service.pending()).extracting(UserResponse::id).containsExactly(7L);
    }

    private static RegistrationRequest donor() {
        return new RegistrationRequest("Nadia", "Ben Ali", "nadia@x.tn", null, Role.DONOR,
                BloodGroup.O_NEG, 36.8, 10.18, null, "Tunis", null, null);
    }

    private static RegistrationRequest hospital(String licence) {
        return new RegistrationRequest("Service", "Urgences", "lac@x.tn", null, Role.HOSPITAL,
                null, 36.83, 10.23, null, "Tunis", "Clinique du Lac", licence);
    }

    private static User pendingSite() {
        return User.builder().id(7L).keycloakId("kc-site").firstName("S").lastName("U").email("lac@x.tn")
                .role(Role.HOSPITAL).siteName("Clinique du Lac").latitude(36.83).longitude(10.23)
                .licenseNumber("MS-TN-1").status(UserStatus.PENDING_VERIFICATION).build();
    }
}
