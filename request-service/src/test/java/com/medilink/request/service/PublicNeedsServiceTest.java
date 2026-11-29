package com.medilink.request.service;

import com.medilink.request.dto.PublicNeedsSummary;
import com.medilink.request.dto.PublicNeedsSummary.Need;
import com.medilink.request.dto.PublicNeedsSummary.Site;
import com.medilink.request.model.BloodGroup;
import com.medilink.request.model.BloodRequest;
import com.medilink.request.model.RequestStatus;
import com.medilink.request.model.Urgency;
import com.medilink.request.repository.BloodRequestRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneId;
import java.time.ZoneOffset;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class PublicNeedsServiceTest {

    static final Instant NOW = Instant.parse("2026-11-29T10:00:00Z");

    @Mock
    BloodRequestRepository repository;

    MutableClock clock;
    PublicNeedsService service;

    @BeforeEach
    void setUp() {
        clock = new MutableClock(NOW);
        service = new PublicNeedsService(repository, clock);
    }

    @Test
    void onlyOpenNeedsWithAPositionAreIncluded() {
        BloodRequest noPosition = need("x", 9L, "Clinique X", null, null, BloodGroup.B_NEG, Urgency.CRITICAL, 9);
        BloodRequest toVerify = need("tv", 4L, null, null, null, BloodGroup.AB_NEG, Urgency.CRITICAL, 5);
        toVerify.setStatus(RequestStatus.TO_VERIFY);
        when(repository.findByStatus(RequestStatus.OPEN)).thenReturn(List.of(
                need("r1", 2L, "Hôpital Charles Nicolle", 36.8024, 10.1625, BloodGroup.O_NEG, Urgency.CRITICAL, 4),
                noPosition, toVerify));

        PublicNeedsSummary s = service.summary();

        verify(repository).findByStatus(RequestStatus.OPEN);
        assertThat(s.openNeeds()).isEqualTo(1);
        assertThat(s.byBloodGroup()).containsOnlyKeys("O-");
        assertThat(s.hospitals()).extracting(Site::siteName).containsExactly("Hôpital Charles Nicolle");
        assertThat(s.updatedAt()).isEqualTo(NOW);
    }

    @Test
    void groupsBySiteAndSortsByMostUrgentThenUnits() {
        when(repository.findByStatus(RequestStatus.OPEN)).thenReturn(List.of(
                need("a1", 3L, "Hôpital Abderrahmen Mami", 36.8625, 10.1956, BloodGroup.A_POS, Urgency.NORMAL, 2),
                need("c1", 2L, "Hôpital Charles Nicolle", 36.8024, 10.1625, BloodGroup.A_POS, Urgency.HIGH, 1),
                need("p1", 5L, "Pharmacie Centrale", 36.80, 10.18, BloodGroup.B_POS, Urgency.CRITICAL, 1),
                need("c2", 2L, "Hôpital Charles Nicolle", 36.8024, 10.1625, BloodGroup.O_NEG, Urgency.CRITICAL, 4),
                need("r1", 6L, "Hôpital La Rabta", 36.80, 10.16, BloodGroup.O_NEG, Urgency.HIGH, 6)));

        PublicNeedsSummary s = service.summary();

        assertThat(s.openNeeds()).isEqualTo(5);
        // CRITICAL sites first, the one with more units first; then HIGH; then NORMAL
        assertThat(s.hospitals()).extracting(Site::siteName).containsExactly(
                "Hôpital Charles Nicolle", "Pharmacie Centrale", "Hôpital La Rabta", "Hôpital Abderrahmen Mami");
        Site charlesNicolle = s.hospitals().get(0);
        assertThat(charlesNicolle.latitude()).isEqualTo(36.8024);
        assertThat(charlesNicolle.longitude()).isEqualTo(10.1625);
        assertThat(charlesNicolle.needs()).containsExactly(
                new Need(BloodGroup.O_NEG, Urgency.CRITICAL, 4),
                new Need(BloodGroup.A_POS, Urgency.HIGH, 1));
        assertThat(s.byBloodGroup()).containsExactly(
                java.util.Map.entry("A+", 2), java.util.Map.entry("O-", 2), java.util.Map.entry("B+", 1));
    }

    @Test
    void sameUrgencyMoreUnitsFirstWithinASite() {
        when(repository.findByStatus(RequestStatus.OPEN)).thenReturn(List.of(
                need("a", 2L, "H", 36.0, 10.0, BloodGroup.A_POS, Urgency.HIGH, 1),
                need("b", 2L, "H", 36.0, 10.0, BloodGroup.O_POS, Urgency.HIGH, 3)));

        assertThat(service.summary().hospitals().get(0).needs()).extracting(Need::units).containsExactly(3, 1);
    }

    @Test
    void emptyWhenNothingIsOpen() {
        when(repository.findByStatus(RequestStatus.OPEN)).thenReturn(List.of());

        PublicNeedsSummary s = service.summary();

        assertThat(s.openNeeds()).isZero();
        assertThat(s.byBloodGroup()).isEmpty();
        assertThat(s.hospitals()).isEmpty();
    }

    @Test
    void secondCallWithinTenSecondsUsesTheCache() {
        when(repository.findByStatus(RequestStatus.OPEN)).thenReturn(List.of(
                need("r1", 2L, "Hôpital Charles Nicolle", 36.8024, 10.1625, BloodGroup.O_NEG, Urgency.CRITICAL, 4)));

        PublicNeedsSummary first = service.summary();
        clock.advance(Duration.ofSeconds(9).plusMillis(999));
        PublicNeedsSummary second = service.summary();

        assertThat(second).isSameAs(first);
        verify(repository, times(1)).findByStatus(RequestStatus.OPEN);
    }

    @Test
    void cacheIsRefreshedAfterTenSeconds() {
        when(repository.findByStatus(RequestStatus.OPEN)).thenReturn(List.of());

        service.summary();
        clock.advance(Duration.ofSeconds(10));
        PublicNeedsSummary refreshed = service.summary();

        verify(repository, times(2)).findByStatus(RequestStatus.OPEN);
        assertThat(refreshed.updatedAt()).isEqualTo(NOW.plusSeconds(10));
    }

    static BloodRequest need(String id, Long siteId, String siteName, Double lat, Double lon,
                             BloodGroup group, Urgency urgency, int units) {
        return BloodRequest.builder().id(id).siteId(siteId).siteName(siteName).latitude(lat).longitude(lon)
                .bloodGroup(group).urgency(urgency).quantity(units).status(RequestStatus.OPEN)
                .notes("secret note " + id).createdAt(NOW).updatedAt(NOW).build();
    }

    static final class MutableClock extends Clock {
        private Instant now;

        MutableClock(Instant now) {
            this.now = now;
        }

        void advance(Duration d) {
            now = now.plus(d);
        }

        @Override
        public ZoneId getZone() {
            return ZoneOffset.UTC;
        }

        @Override
        public Clock withZone(ZoneId zone) {
            return this;
        }

        @Override
        public Instant instant() {
            return now;
        }
    }
}
