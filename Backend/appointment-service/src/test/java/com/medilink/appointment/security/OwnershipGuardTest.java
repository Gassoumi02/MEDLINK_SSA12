package com.medilink.appointment.security;

import com.medilink.appointment.client.UserClient;
import com.medilink.appointment.client.UserDto;
import com.medilink.appointment.exception.UserNotFoundException;
import com.medilink.appointment.exception.UserServiceUnavailableException;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationToken;

import java.time.Duration;
import java.util.Arrays;
import java.util.concurrent.atomic.AtomicLong;

import static org.assertj.core.api.Assertions.assertThatCode;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.*;

class OwnershipGuardTest {

    private final UserClient users = mock(UserClient.class);
    private final AtomicLong nanos = new AtomicLong(1_000L);
    private OwnershipGuard guard;

    @BeforeEach
    void setUp() {
        guard = new OwnershipGuard(true, users, Duration.ofMinutes(5), nanos::get);
    }

    @AfterEach
    void clear() {
        SecurityContextHolder.clearContext();
    }

    @Test
    void donorActingForHimselfPasses() {
        login("kc-amira", "ROLE_DONOR");
        when(users.me()).thenReturn(user(5L));
        assertThatCode(() -> guard.checkOwnDonor(5L)).doesNotThrowAnyException();
    }

    @Test
    void donorActingForAnotherDonorIs403() {
        login("kc-amira", "ROLE_DONOR");
        when(users.me()).thenReturn(user(5L));
        assertThatThrownBy(() -> guard.checkOwnDonor(6L))
                .isInstanceOf(AccessDeniedException.class)
                .hasMessage("You can only act for your own donor profile");
    }

    @Test
    void donorWithoutProfileIs403() {
        login("kc-newdonor", "ROLE_DONOR");
        when(users.me()).thenThrow(new UserNotFoundException("current user has no MediLink profile"));
        assertThatThrownBy(() -> guard.checkOwnDonor(5L)).isInstanceOf(AccessDeniedException.class);
    }

    @Test
    void userDownPropagatesAs503Exception() {
        login("kc-amira", "ROLE_DONOR");
        when(users.me()).thenThrow(new UserServiceUnavailableException());
        assertThatThrownBy(() -> guard.checkOwnDonor(5L))
                .isInstanceOf(UserServiceUnavailableException.class)
                .hasMessage("User service unavailable");
    }

    @Test
    void adminHospitalAndPharmacyAreNotChecked() {
        for (String role : new String[]{"ROLE_ADMIN", "ROLE_HOSPITAL", "ROLE_PHARMACY"}) {
            login("kc-x", role);
            assertThatCode(() -> guard.checkOwnDonor(42L)).doesNotThrowAnyException();
        }
        login("kc-x", "ROLE_DONOR", "ROLE_ADMIN"); // admin wins
        assertThatCode(() -> guard.checkOwnDonor(42L)).doesNotThrowAnyException();
        verifyNoInteractions(users);
    }

    @Test
    void securityDisabledSkipsTheCheck() {
        guard = new OwnershipGuard(false, users, Duration.ofMinutes(5), nanos::get);
        login("kc-amira", "ROLE_DONOR");
        assertThatCode(() -> guard.checkOwnDonor(42L)).doesNotThrowAnyException();
        verifyNoInteractions(users);
    }

    @Test
    void idIsCachedPerSubjectForTheTtl() {
        when(users.me()).thenReturn(user(5L), user(6L));
        login("kc-amira", "ROLE_DONOR");
        guard.checkOwnDonor(5L);
        nanos.addAndGet(Duration.ofMinutes(4).toNanos());
        guard.checkOwnDonor(5L);
        verify(users, times(1)).me();

        nanos.addAndGet(Duration.ofMinutes(2).toNanos()); // past 5 min: asked again
        assertThatThrownBy(() -> guard.checkOwnDonor(5L)).isInstanceOf(AccessDeniedException.class);
        verify(users, times(2)).me();
    }

    @Test
    void cacheIsKeyedBySubject() {
        when(users.me()).thenReturn(user(5L), user(7L));
        login("kc-amira", "ROLE_DONOR");
        guard.checkOwnDonor(5L);
        login("kc-sarra", "ROLE_DONOR");
        guard.checkOwnDonor(7L);
        verify(users, times(2)).me();
    }

    @Test
    void failuresAreNotCached() {
        when(users.me()).thenThrow(new UserServiceUnavailableException()).thenReturn(user(5L));
        login("kc-amira", "ROLE_DONOR");
        assertThatThrownBy(() -> guard.checkOwnDonor(5L)).isInstanceOf(UserServiceUnavailableException.class);
        assertThatCode(() -> guard.checkOwnDonor(5L)).doesNotThrowAnyException();
    }

    private static void login(String sub, String... roles) {
        Jwt jwt = Jwt.withTokenValue("t").header("alg", "none").subject(sub).build();
        SecurityContextHolder.getContext().setAuthentication(new JwtAuthenticationToken(jwt,
                Arrays.stream(roles).map(SimpleGrantedAuthority::new).toList()));
    }

    private static UserDto user(Long id) {
        return new UserDto(id, "kc", "DONOR", "O-");
    }
}
