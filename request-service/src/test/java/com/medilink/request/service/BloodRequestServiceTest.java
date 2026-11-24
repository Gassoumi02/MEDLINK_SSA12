package com.medilink.request.service;

import com.medilink.request.client.SiteCheck;
import com.medilink.request.client.UserClient;
import com.medilink.request.dto.BloodRequestCreate;
import com.medilink.request.dto.BloodRequestResponse;
import com.medilink.request.exception.InvalidStatusException;
import com.medilink.request.exception.RequestNotFoundException;
import com.medilink.request.exception.SiteNotFoundException;
import com.medilink.request.exception.UserServiceUnavailableException;
import com.medilink.request.model.BloodGroup;
import com.medilink.request.model.BloodRequest;
import com.medilink.request.model.RequestStatus;
import com.medilink.request.model.Urgency;
import com.medilink.request.repository.BloodRequestRepository;
import com.medilink.request.security.AccessGuard;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class BloodRequestServiceTest {

    private static final Instant NOW = Instant.parse("2026-11-23T10:00:00Z");
    private static final SiteCheck CHARLES_NICOLLE =
            new SiteCheck(2L, true, "HOSPITAL", "Hôpital Charles Nicolle", 36.8024, 10.1625, false);

    @Mock
    BloodRequestRepository repository;

    @Mock
    UserClient userClient;

    @Mock
    AccessGuard accessGuard;

    BloodRequestService service;

    @BeforeEach
    void setUp() {
        service = new BloodRequestService(repository, userClient, accessGuard, Clock.fixed(NOW, ZoneOffset.UTC));
    }

    @Test
    void createWithKnownSiteIsOpenWithPosition() {
        when(userClient.siteExists(2L)).thenReturn(CHARLES_NICOLLE);
        when(repository.save(any(BloodRequest.class))).thenAnswer(inv -> withId(inv.getArgument(0), "r1"));

        BloodRequestResponse created = service.create(body(2L));

        assertThat(created.id()).isEqualTo("r1");
        assertThat(created.status()).isEqualTo(RequestStatus.OPEN);
        assertThat(created.siteName()).isEqualTo("Hôpital Charles Nicolle");
        assertThat(created.latitude()).isEqualTo(36.8024);
        assertThat(created.longitude()).isEqualTo(10.1625);
        assertThat(created.bloodGroup()).isEqualTo(BloodGroup.O_NEG);
        assertThat(created.quantity()).isEqualTo(4);
        assertThat(created.createdAt()).isEqualTo(NOW);
        assertThat(created.updatedAt()).isEqualTo(NOW);
    }

    @Test
    void createWithUnknownSiteIs400AndNothingSaved() {
        when(userClient.siteExists(99L)).thenReturn(new SiteCheck(99L, false, null, null, null, null, false));

        assertThatThrownBy(() -> service.create(body(99L)))
                .isInstanceOf(SiteNotFoundException.class)
                .hasMessage("Site 99 not found");
        verify(repository, never()).save(any());
    }

    @Test
    void createWhileUserServiceDownIsSavedToVerifyWithoutPosition() {
        when(userClient.siteExists(2L)).thenReturn(SiteCheck.unavailable(2L));
        when(repository.save(any(BloodRequest.class))).thenAnswer(inv -> withId(inv.getArgument(0), "r2"));

        BloodRequestResponse created = service.create(body(2L));

        assertThat(created.status()).isEqualTo(RequestStatus.TO_VERIFY);
        assertThat(created.siteName()).isNull();
        assertThat(created.latitude()).isNull();
        assertThat(created.longitude()).isNull();
    }

    @Test
    void urgentIsSortedByUrgencyThenOldestFirst() {
        BloodRequest normalOld = request("normal-old", Urgency.NORMAL, NOW.minusSeconds(900));
        BloodRequest criticalNew = request("critical-new", Urgency.CRITICAL, NOW.minusSeconds(10));
        BloodRequest criticalOld = request("critical-old", Urgency.CRITICAL, NOW.minusSeconds(600));
        BloodRequest high = request("high", Urgency.HIGH, NOW.minusSeconds(1000));
        when(repository.findByStatus(RequestStatus.OPEN)).thenReturn(List.of(normalOld, criticalNew, high, criticalOld));

        assertThat(service.urgent()).extracting(BloodRequestResponse::id)
                .containsExactly("critical-old", "critical-new", "high", "normal-old");
    }

    @Test
    void unknownRequestIsNotFound() {
        when(repository.findById("nope")).thenReturn(Optional.empty());
        assertThatThrownBy(() -> service.getById("nope"))
                .isInstanceOf(RequestNotFoundException.class)
                .hasMessage("Blood request nope not found");
    }

    @Test
    void updateStatusChangesStatusAndTimestamp() {
        BloodRequest open = request("r1", Urgency.CRITICAL, NOW.minusSeconds(60));
        when(repository.findById("r1")).thenReturn(Optional.of(open));
        when(repository.save(any(BloodRequest.class))).thenAnswer(inv -> inv.getArgument(0));

        BloodRequestResponse updated = service.updateStatus("r1", RequestStatus.FULFILLED);

        assertThat(updated.status()).isEqualTo(RequestStatus.FULFILLED);
        assertThat(updated.updatedAt()).isEqualTo(NOW);
    }

    @Test
    void cannotOpenARequestWithoutVerifiedPosition() {
        BloodRequest toVerify = toVerify("r3");
        when(repository.findById("r3")).thenReturn(Optional.of(toVerify));

        assertThatThrownBy(() -> service.updateStatus("r3", RequestStatus.OPEN))
                .isInstanceOf(InvalidStatusException.class);
        verify(repository, never()).save(any());
    }

    @Test
    void verifyOpensRequestWhenSiteExists() {
        when(repository.findById("r3")).thenReturn(Optional.of(toVerify("r3")));
        when(userClient.siteExists(2L)).thenReturn(CHARLES_NICOLLE);
        when(repository.save(any(BloodRequest.class))).thenAnswer(inv -> inv.getArgument(0));

        BloodRequestResponse verified = service.verify("r3");

        assertThat(verified.status()).isEqualTo(RequestStatus.OPEN);
        assertThat(verified.siteName()).isEqualTo("Hôpital Charles Nicolle");
        assertThat(verified.latitude()).isEqualTo(36.8024);
    }

    @Test
    void verifyCancelsRequestWhenSiteIsUnknown() {
        when(repository.findById("r3")).thenReturn(Optional.of(toVerify("r3")));
        when(userClient.siteExists(2L)).thenReturn(new SiteCheck(2L, false, null, null, null, null, false));
        when(repository.save(any(BloodRequest.class))).thenAnswer(inv -> inv.getArgument(0));

        assertThat(service.verify("r3").status()).isEqualTo(RequestStatus.CANCELLED);
    }

    @Test
    void verifyWhileUserServiceStillDownIs503AndStaysToVerify() {
        BloodRequest toVerify = toVerify("r3");
        when(repository.findById("r3")).thenReturn(Optional.of(toVerify));
        when(userClient.siteExists(2L)).thenReturn(SiteCheck.unavailable(2L));

        assertThatThrownBy(() -> service.verify("r3")).isInstanceOf(UserServiceUnavailableException.class);
        assertThat(toVerify.getStatus()).isEqualTo(RequestStatus.TO_VERIFY);
        verify(repository, never()).save(any());
    }

    @Test
    void verifyOnlyAppliesToToVerifyRequests() {
        when(repository.findById("r1")).thenReturn(Optional.of(request("r1", Urgency.HIGH, NOW)));

        assertThatThrownBy(() -> service.verify("r1")).isInstanceOf(InvalidStatusException.class);
        verifyNoInteractions(userClient);
    }

    private static BloodRequestCreate body(Long siteId) {
        return new BloodRequestCreate(siteId, BloodGroup.O_NEG, 4, Urgency.CRITICAL, "urgent", null);
    }

    private static BloodRequest withId(BloodRequest r, String id) {
        r.setId(id);
        return r;
    }

    private static BloodRequest request(String id, Urgency urgency, Instant createdAt) {
        return BloodRequest.builder().id(id).siteId(2L).siteName("Hôpital Charles Nicolle")
                .latitude(36.8024).longitude(10.1625).bloodGroup(BloodGroup.O_NEG).quantity(1)
                .urgency(urgency).status(RequestStatus.OPEN).createdAt(createdAt).updatedAt(createdAt).build();
    }

    private static BloodRequest toVerify(String id) {
        return BloodRequest.builder().id(id).siteId(2L).bloodGroup(BloodGroup.O_NEG).quantity(2)
                .urgency(Urgency.CRITICAL).status(RequestStatus.TO_VERIFY).createdAt(NOW).updatedAt(NOW).build();
    }
}
