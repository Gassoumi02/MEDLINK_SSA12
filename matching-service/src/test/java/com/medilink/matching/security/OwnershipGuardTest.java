package com.medilink.matching.security;

import com.medilink.matching.client.UserClient;
import com.medilink.matching.client.UserDto;
import com.medilink.matching.exception.UserServiceUnavailableException;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.ResponseEntity;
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
        when(users.me()).thenReturn(me(5L));
        assertThatCode(() -> guard.checkOwnDonor(5L)).doesNotThrowAnyException();
    }

    @Test
    void donorActingForAnotherDonorIs403() {
        login("kc-amira", "ROLE_DONOR");
        when(users.me()).thenReturn(me(5L));
        assertThatThrownBy(() -> guard.checkOwnDonor(6L))
                .isInstanceOf(AccessDeniedException.class)
                .hasMessage("You can only act for your own donor profile");
    }

    @Test
    void donorWithoutProfileIs403() {
        login("kc-newdonor", "ROLE_DONOR");
        when(users.me()).thenReturn(ResponseEntity.notFound().build());
        assertThatThrownBy(() -> guard.checkOwnDonor(5L)).isInstanceOf(AccessDeniedException.class);
    }

    @Test
    void userDownIs503() {
        login("kc-amira", "ROLE_DONOR");
        when(users.me()).thenReturn(ResponseEntity.status(503).build());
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
        login("kc-x", "ROLE_DONOR", "ROLE_ADMIN");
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
        when(users.me()).thenReturn(me(5L), me(6L));
        login("kc-amira", "ROLE_DONOR");
        guard.checkOwnDonor(5L);
        nanos.addAndGet(Duration.ofMinutes(4).toNanos());
        guard.checkOwnDonor(5L);
        verify(users, times(1)).me();

        nanos.addAndGet(Duration.ofMinutes(2).toNanos());
        assertThatThrownBy(() -> guard.checkOwnDonor(5L)).isInstanceOf(AccessDeniedException.class);
        verify(users, times(2)).me();

        login("kc-sarra", "ROLE_DONOR"); // another sub is not served from the cache
        when(users.me()).thenReturn(me(7L));
        guard.checkOwnDonor(7L);
        verify(users, times(3)).me();
    }

    @Test
    void failuresAreNotCached() {
        when(users.me()).thenReturn(ResponseEntity.status(503).build(), me(5L));
        login("kc-amira", "ROLE_DONOR");
        assertThatThrownBy(() -> guard.checkOwnDonor(5L)).isInstanceOf(UserServiceUnavailableException.class);
        assertThatCode(() -> guard.checkOwnDonor(5L)).doesNotThrowAnyException();
    }

    private static void login(String sub, String... roles) {
        Jwt jwt = Jwt.withTokenValue("t").header("alg", "none").subject(sub).build();
        SecurityContextHolder.getContext().setAuthentication(new JwtAuthenticationToken(jwt,
                Arrays.stream(roles).map(SimpleGrantedAuthority::new).toList()));
    }

    private static ResponseEntity<UserDto> me(Long id) {
        return ResponseEntity.ok(new UserDto(id, "kc", "DONOR"));
    }
}
