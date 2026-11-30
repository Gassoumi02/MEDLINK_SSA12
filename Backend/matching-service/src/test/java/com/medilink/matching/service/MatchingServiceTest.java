package com.medilink.matching.service;

import com.medilink.matching.client.DonationClient;
import com.medilink.matching.client.DonorDto;
import com.medilink.matching.client.EligibilityDto;
import com.medilink.matching.client.RequestClient;
import com.medilink.matching.client.RequestDto;
import com.medilink.matching.client.UserClient;
import com.medilink.matching.exception.MatchingPostponedException;
import com.medilink.matching.exception.NotFoundException;
import com.medilink.matching.exception.RequestNotMatchableException;
import com.medilink.matching.model.Alert;
import com.medilink.matching.model.MatchResult;
import com.medilink.matching.model.MatchedDonor;
import com.medilink.matching.store.InMemoryMatchStore;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.List;

import static com.medilink.matching.model.BloodGroup.*;
import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.*;

class MatchingServiceTest {

    static final String REQ = "demo-o-neg-charles-nicolle";

    static final DonorDto AMIRA = new DonorDto(5L, "Amira", "Trabelsi", O_NEG, 36.8065, 10.1815, "Tunis");
    static final DonorDto YOUSSEF = new DonorDto(6L, "Youssef", "Ben Salah", O_NEG, 36.8530, 10.1950, "Ariana");
    static final DonorDto SARRA = new DonorDto(7L, "Sarra", "Mejri", O_NEG, 36.7470, 10.2150, "Ben Arous");
    static final DonorDto SAMI = new DonorDto(15L, "Sami", "Bouazizi", O_NEG, 35.8256, 10.6084, "Sousse");

    RequestClient requestClient = mock(RequestClient.class);
    UserClient userClient = mock(UserClient.class);
    DonationClient donationClient = mock(DonationClient.class);
    InMemoryMatchStore store = new InMemoryMatchStore();
    MatchingService service = new MatchingService(requestClient, userClient, donationClient, store,
            Clock.fixed(Instant.parse("2026-11-23T10:00:00Z"), ZoneOffset.UTC), 100);

    @BeforeEach
    void stubs() {
        when(requestClient.getRequest(REQ)).thenReturn(ResponseEntity.ok(openRequest()));
        when(userClient.donors("O-")).thenReturn(ResponseEntity.ok(List.of(SAMI, SARRA, AMIRA, YOUSSEF)));
        when(donationClient.eligibility(anyLong())).thenAnswer(inv ->
                ResponseEntity.ok(new EligibilityDto(inv.getArgument(0), true, null, null)));
    }

    @Test
    void ranksNearestFirstAndAlertsEachDonor() {
        MatchResult result = service.match(REQ, 10);

        assertThat(result.donors()).extracting(MatchedDonor::donorId).containsExactly(5L, 6L, 7L, 15L);
        assertThat(result.donors().get(0).distanceKm()).isBetween(1.5, 2.0);
        assertThat(result.donors().get(3).distanceKm()).isGreaterThan(100);
        assertThat(result.compatibleGroups()).containsExactly(O_NEG);
        assertThat(result.alertsSent()).isEqualTo(4);
        assertThat(result.warning()).isNull();
        assertThat(store.findResult(REQ)).contains(result);

        Alert alert = store.findAlerts(5L).get(0);
        assertThat(alert.requestId()).isEqualTo(REQ);
        assertThat(alert.siteId()).isEqualTo(2L);
        assertThat(alert.siteName()).isEqualTo("Hôpital Charles Nicolle");
        assertThat(alert.urgency()).isEqualTo("CRITICAL");
        assertThat(alert.bloodGroup()).isEqualTo(O_NEG);
        assertThat(alert.read()).isFalse();
        assertThat(service.notified(REQ, 5L).notified()).isTrue();
        assertThat(service.notified(REQ, 8L).notified()).isFalse();
    }

    @Test
    void limitKeepsTheNearestAndStopsCallingDonation() {
        MatchResult result = service.match(REQ, 2);

        assertThat(result.donors()).extracting(MatchedDonor::donorId).containsExactly(5L, 6L);
        assertThat(result.alertsSent()).isEqualTo(2);
        assertThat(service.notified(REQ, 7L).notified()).isFalse();
        verify(donationClient, times(2)).eligibility(anyLong());
    }

    @Test
    void ineligibleDonorsAreSkippedAndTheNextOneTakesThePlace() {
        when(donationClient.eligibility(5L)).thenReturn(ResponseEntity.ok(new EligibilityDto(5L, false, null, null)));
        when(donationClient.eligibility(6L)).thenReturn(ResponseEntity.notFound().build());

        MatchResult result = service.match(REQ, 2);

        assertThat(result.donors()).extracting(MatchedDonor::donorId).containsExactly(7L, 15L);
    }

    @Test
    void incompatibleOrPositionlessOrDuplicateDonorsAreIgnored() {
        DonorDto oPos = new DonorDto(9L, "Mehdi", "Khelifi", O_POS, 36.80, 10.16, "La Marsa");
        DonorDto noPosition = new DonorDto(10L, "No", "Where", O_NEG, null, null, null);
        when(userClient.donors("O-")).thenReturn(ResponseEntity.ok(List.of(oPos, noPosition, AMIRA, AMIRA)));

        assertThat(service.match(REQ, 10).donors()).extracting(MatchedDonor::donorId).containsExactly(5L);
    }

    @Test
    void sendsAllCompatibleGroupsToUser() {
        RequestDto aPos = new RequestDto("r-a", 3L, "Mami", 36.8625, 10.1956, A_POS, 1, "NORMAL", "OPEN");
        when(requestClient.getRequest("r-a")).thenReturn(ResponseEntity.ok(aPos));
        when(userClient.donors(anyString())).thenReturn(ResponseEntity.ok(List.of()));

        MatchResult result = service.match("r-a", 10);

        verify(userClient).donors("A+,A-,O+,O-");
        assertThat(result.donors()).isEmpty();
        assertThat(result.compatibleGroups()).containsExactly(A_POS, A_NEG, O_POS, O_NEG);
    }

    @Test
    void rerunIsIdempotent() {
        service.match(REQ, 10);
        Alert first = store.findAlerts(5L).get(0);
        service.markRead(5L, first.id());

        MatchResult second = service.match(REQ, 2);

        assertThat(second.alertsSent()).isZero();
        assertThat(second.donors()).hasSize(2);
        assertThat(store.findResult(REQ)).contains(second); // replaced
        assertThat(store.findAlerts(5L)).hasSize(1);
        assertThat(store.findAlerts(5L).get(0).id()).isEqualTo(first.id());
        assertThat(store.findAlerts(5L).get(0).read()).isTrue(); // existing alert kept as is
    }

    @Test
    void alertsOfADonorAreNewestFirst() {
        RequestDto other = new RequestDto("r-2", 3L, "Mami", 36.8625, 10.1956, O_NEG, 2, "HIGH", "OPEN");
        when(requestClient.getRequest("r-2")).thenReturn(ResponseEntity.ok(other));
        service.match(REQ, 10);
        MatchingService later = new MatchingService(requestClient, userClient, donationClient, store,
                Clock.fixed(Instant.parse("2026-11-23T11:00:00Z"), ZoneOffset.UTC), 100);
        later.match("r-2", 10);

        assertThat(service.alerts(5L)).extracting(Alert::requestId).containsExactly("r-2", REQ);
        assertThat(service.alerts(99L)).isEmpty();
    }

    @Test
    void donationDownMeansNoDonorProposedAndAWarning() {
        when(donationClient.eligibility(6L)).thenReturn(ResponseEntity.status(HttpStatus.SERVICE_UNAVAILABLE).build());

        MatchResult result = service.match(REQ, 10);

        assertThat(result.donors()).isEmpty();
        assertThat(result.alertsSent()).isZero();
        assertThat(result.warning()).isEqualTo("Donation service unavailable: no donor proposed until it is back");
        assertThat(store.findAlerts(5L)).isEmpty();
        assertThat(store.findResult(REQ)).contains(result);
    }

    @Test
    void requestDownIsPostponed() {
        when(requestClient.getRequest(REQ)).thenReturn(ResponseEntity.status(HttpStatus.SERVICE_UNAVAILABLE).build());
        assertThatThrownBy(() -> service.match(REQ, 10))
                .isInstanceOf(MatchingPostponedException.class)
                .hasMessage("Matching postponed: request service unavailable");
        verifyNoInteractions(userClient, donationClient);
    }

    @Test
    void userDownIsPostponed() {
        when(userClient.donors("O-")).thenReturn(ResponseEntity.status(HttpStatus.SERVICE_UNAVAILABLE).build());
        assertThatThrownBy(() -> service.match(REQ, 10))
                .isInstanceOf(MatchingPostponedException.class)
                .hasMessage("Matching postponed: user service unavailable");
        verifyNoInteractions(donationClient);
        assertThat(store.findResult(REQ)).isEmpty();
    }

    @Test
    void unknownRequestIs404() {
        when(requestClient.getRequest("nope")).thenReturn(ResponseEntity.notFound().build());
        assertThatThrownBy(() -> service.match("nope", 10)).isInstanceOf(NotFoundException.class);
    }

    @Test
    void notOpenOrPositionlessRequestIs409() {
        RequestDto toVerify = new RequestDto("r-v", 2L, null, null, null, O_NEG, 1, "HIGH", "TO_VERIFY");
        when(requestClient.getRequest("r-v")).thenReturn(ResponseEntity.ok(toVerify));
        assertThatThrownBy(() -> service.match("r-v", 10)).isInstanceOf(RequestNotMatchableException.class)
                .hasMessageContaining("TO_VERIFY");

        RequestDto noPos = new RequestDto("r-p", 2L, "x", null, null, O_NEG, 1, "HIGH", "OPEN");
        when(requestClient.getRequest("r-p")).thenReturn(ResponseEntity.ok(noPos));
        assertThatThrownBy(() -> service.match("r-p", 10)).isInstanceOf(RequestNotMatchableException.class)
                .hasMessageContaining("position");
    }

    @Test
    void limitMustBeBetween1And100() {
        assertThatThrownBy(() -> service.match(REQ, 0)).isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> service.match(REQ, 101)).isInstanceOf(IllegalArgumentException.class);
    }

    @Test
    void neverMatchedAndUnknownAlertAre404() {
        assertThatThrownBy(() -> service.getResult("never")).isInstanceOf(NotFoundException.class);
        assertThatThrownBy(() -> service.markRead(5L, "nope")).isInstanceOf(NotFoundException.class);
    }

    static RequestDto openRequest() {
        return new RequestDto(REQ, 2L, "Hôpital Charles Nicolle", 36.8024, 10.1625, O_NEG, 4, "CRITICAL", "OPEN");
    }
}
