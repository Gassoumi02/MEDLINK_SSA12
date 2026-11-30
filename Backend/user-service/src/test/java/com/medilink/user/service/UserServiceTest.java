package com.medilink.user.service;

import com.medilink.user.dto.LocationRequest;
import com.medilink.user.dto.SiteCheckResponse;
import com.medilink.user.dto.UserRequest;
import com.medilink.user.dto.UserResponse;
import com.medilink.user.exception.DuplicateEmailException;
import com.medilink.user.exception.InvalidUserException;
import com.medilink.user.exception.UserNotFoundException;
import com.medilink.user.model.BloodGroup;
import com.medilink.user.model.Role;
import com.medilink.user.model.User;
import com.medilink.user.repository.UserRepository;
import com.medilink.user.security.AccessGuard;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.security.access.AccessDeniedException;

import java.util.List;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class UserServiceTest {

    @Mock
    UserRepository repository;

    @Mock
    AccessGuard accessGuard;

    UserService service;

    @BeforeEach
    void setUp() {
        service = new UserService(repository, accessGuard);
    }

    @Test
    void createsDonor() {
        when(accessGuard.isAdmin()).thenReturn(true);
        when(repository.existsByEmailIgnoreCase("amira@x.tn")).thenReturn(false);
        when(repository.save(any(User.class))).thenAnswer(inv -> {
            User u = inv.getArgument(0);
            u.setId(1L);
            return u;
        });

        UserResponse created = service.create(donorRequest("Amira@x.tn ", BloodGroup.O_NEG));

        assertThat(created.id()).isEqualTo(1L);
        assertThat(created.email()).isEqualTo("amira@x.tn");
        assertThat(created.bloodGroup()).isEqualTo(BloodGroup.O_NEG);
        assertThat(created.active()).isTrue();
    }

    @Test
    void nonAdminProfileIsLinkedToHisKeycloakAccount() {
        when(accessGuard.isAdmin()).thenReturn(false);
        when(accessGuard.currentSubject()).thenReturn(Optional.of("kc-123"));
        when(repository.save(any(User.class))).thenAnswer(inv -> inv.getArgument(0));

        UserResponse created = service.create(donorRequest("d@x.tn", BloodGroup.A_POS));

        assertThat(created.keycloakId()).isEqualTo("kc-123");
    }

    @Test
    void nonAdminCannotCreateAdmin() {
        when(accessGuard.isAdmin()).thenReturn(false);
        UserRequest admin = new UserRequest(null, "A", "B", "a@x.tn", null, Role.ADMIN,
                null, null, null, null, null, null);
        assertThatThrownBy(() -> service.create(admin)).isInstanceOf(AccessDeniedException.class);
    }

    @Test
    void rejectsDuplicateEmail() {
        when(accessGuard.isAdmin()).thenReturn(true);
        when(repository.existsByEmailIgnoreCase("dup@x.tn")).thenReturn(true);
        assertThatThrownBy(() -> service.create(donorRequest("dup@x.tn", BloodGroup.O_POS)))
                .isInstanceOf(DuplicateEmailException.class);
        verify(repository, never()).save(any());
    }

    @Test
    void donorWithoutBloodGroupIsInvalid() {
        assertThatThrownBy(() -> service.create(donorRequest("d@x.tn", null)))
                .isInstanceOf(InvalidUserException.class).hasMessageContaining("blood group");
    }

    @Test
    void hospitalWithoutSiteNameIsInvalid() {
        UserRequest r = new UserRequest(null, "H", "H", "h@x.tn", null, Role.HOSPITAL,
                null, 36.8, 10.1, null, "Tunis", " ");
        assertThatThrownBy(() -> service.create(r))
                .isInstanceOf(InvalidUserException.class).hasMessageContaining("site name");
    }

    @Test
    void hospitalWithBloodGroupIsInvalid() {
        UserRequest r = new UserRequest(null, "H", "H", "h@x.tn", null, Role.HOSPITAL,
                BloodGroup.O_NEG, 36.8, 10.1, null, "Tunis", "Hosp");
        assertThatThrownBy(() -> service.create(r)).isInstanceOf(InvalidUserException.class);
    }

    @Test
    void donorWithoutPositionIsInvalid() {
        UserRequest r = new UserRequest(null, "D", "D", "d@x.tn", null, Role.DONOR,
                BloodGroup.O_NEG, null, null, null, null, null);
        assertThatThrownBy(() -> service.create(r))
                .isInstanceOf(InvalidUserException.class).hasMessageContaining("latitude");
    }

    @Test
    void unknownUserThrowsNotFound() {
        when(repository.findById(42L)).thenReturn(Optional.empty());
        assertThatThrownBy(() -> service.getById(42L)).isInstanceOf(UserNotFoundException.class);
    }

    @Test
    void deactivateIsSoftDelete() {
        User u = donor(5L, "kc-5");
        when(repository.findById(5L)).thenReturn(Optional.of(u));
        service.deactivate(5L);
        assertThat(u.isActive()).isFalse();
        verify(repository, never()).delete(any());
    }

    @Test
    void updateLocationChecksOwnership() {
        User u = donor(5L, "kc-5");
        when(repository.findById(5L)).thenReturn(Optional.of(u));
        doThrow(new AccessDeniedException("no")).when(accessGuard).checkOwnerOrAdmin(u);
        assertThatThrownBy(() -> service.updateLocation(5L, new LocationRequest(1.0, 2.0)))
                .isInstanceOf(AccessDeniedException.class);
        assertThat(u.getLatitude()).isEqualTo(36.8);
    }

    @Test
    void updateLocationByOwner() {
        User u = donor(5L, "kc-5");
        when(repository.findById(5L)).thenReturn(Optional.of(u));
        UserResponse r = service.updateLocation(5L, new LocationRequest(36.9, 10.3));
        assertThat(r.latitude()).isEqualTo(36.9);
        assertThat(r.longitude()).isEqualTo(10.3);
    }

    @Test
    void nonAdminCannotChangeHisRole() {
        User u = donor(5L, "kc-5");
        when(repository.findById(5L)).thenReturn(Optional.of(u));
        when(accessGuard.isAdmin()).thenReturn(false);
        UserRequest r = new UserRequest(null, "D", "D", "d5@x.tn", null, Role.HOSPITAL,
                null, 36.8, 10.1, null, null, "Hosp");
        assertThatThrownBy(() -> service.update(5L, r)).isInstanceOf(AccessDeniedException.class);
    }

    @Test
    void siteCheck() {
        User hospital = User.builder().id(2L).firstName("H").lastName("H").email("h@x.tn")
                .role(Role.HOSPITAL).siteName("Charles Nicolle").latitude(36.8).longitude(10.16).build();
        when(repository.findById(2L)).thenReturn(Optional.of(hospital));
        when(repository.findById(5L)).thenReturn(Optional.of(donor(5L, null)));
        when(repository.findById(9L)).thenReturn(Optional.empty());

        SiteCheckResponse ok = service.checkSite(2L);
        assertThat(ok.exists()).isTrue();
        assertThat(ok.siteName()).isEqualTo("Charles Nicolle");
        assertThat(service.checkSite(5L).exists()).isFalse(); // a donor is not a site
        assertThat(service.checkSite(9L).exists()).isFalse();
    }

    @Test
    void findDonorsSkipsDonorsWithoutPosition() {
        User noPos = donor(6L, null);
        noPos.setLatitude(null);
        when(repository.findByRoleAndBloodGroupInAndActiveTrue(Role.DONOR, List.of(BloodGroup.O_NEG)))
                .thenReturn(List.of(donor(5L, null), noPos));
        assertThat(service.findDonors(List.of(BloodGroup.O_NEG))).hasSize(1);
    }

    @Test
    void parsesBloodGroups() {
        assertThat(UserService.parseBloodGroups(List.of("O-,A+", "O_NEG", "ab ", "B")))
                .containsExactly(BloodGroup.O_NEG, BloodGroup.A_POS, BloodGroup.AB_POS, BloodGroup.B_POS);
        assertThat(UserService.parseBloodGroups(null)).isEmpty();
        assertThatThrownBy(() -> UserService.parseBloodGroups(List.of("Z+")))
                .isInstanceOf(IllegalArgumentException.class);
    }

    private static UserRequest donorRequest(String email, BloodGroup group) {
        return new UserRequest(null, "Amira", "Trabelsi", email, "+216", Role.DONOR,
                group, 36.8065, 10.1815, null, "Tunis", null);
    }

    private static User donor(Long id, String keycloakId) {
        return User.builder().id(id).keycloakId(keycloakId).firstName("D").lastName("D")
                .email("d" + id + "@x.tn").role(Role.DONOR).bloodGroup(BloodGroup.O_NEG)
                .latitude(36.8).longitude(10.18).build();
    }
}
