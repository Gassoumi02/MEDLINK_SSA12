package com.medilink.user.service;

import com.medilink.user.model.BloodGroup;
import com.medilink.user.model.Role;
import com.medilink.user.model.User;
import com.medilink.user.model.UserStatus;
import com.medilink.user.repository.UserRepository;
import com.medilink.user.security.AccessGuard;
import org.junit.jupiter.api.Test;

import java.util.List;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

/** Unverified accounts never reach the other services: Matching (donors) and Request (site check). */
class PendingSiteVisibilityTest {

    UserRepository repository = mock(UserRepository.class);
    UserService service = new UserService(repository, mock(AccessGuard.class));

    @Test
    void pendingHospitalIsNotFoundBySiteCheck() {
        when(repository.findById(9L)).thenReturn(Optional.of(site(9L, UserStatus.PENDING_VERIFICATION)));
        when(repository.findById(2L)).thenReturn(Optional.of(site(2L, UserStatus.ACTIVE)));
        assertThat(service.checkSite(9L).exists()).isFalse();
        assertThat(service.checkSite(2L).exists()).isTrue();
    }

    @Test
    void onlyActiveDonorsAreProposed() {
        when(repository.findByRoleAndBloodGroupInAndActiveTrue(Role.DONOR, List.of(BloodGroup.O_NEG)))
                .thenReturn(List.of(donor(5L, UserStatus.ACTIVE), donor(6L, UserStatus.REJECTED)));
        assertThat(service.findDonors(List.of(BloodGroup.O_NEG))).extracting(d -> d.id()).containsExactly(5L);
    }

    private static User site(Long id, UserStatus status) {
        return User.builder().id(id).firstName("S").lastName("H").email(id + "@x.tn").role(Role.HOSPITAL)
                .siteName("Site " + id).latitude(36.8).longitude(10.2).status(status).build();
    }

    private static User donor(Long id, UserStatus status) {
        return User.builder().id(id).firstName("D").lastName("D").email(id + "@d.tn").role(Role.DONOR)
                .bloodGroup(BloodGroup.O_NEG).latitude(36.8).longitude(10.2).status(status).build();
    }
}
