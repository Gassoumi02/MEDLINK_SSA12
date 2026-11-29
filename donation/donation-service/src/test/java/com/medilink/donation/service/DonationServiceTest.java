package com.medilink.donation.service;

import com.medilink.donation.config.DonationProperties;
import com.medilink.donation.dto.DonationRequest;
import com.medilink.donation.dto.DonationResponse;
import com.medilink.donation.dto.EligibilityResponse;
import com.medilink.donation.dto.SiteStatsResponse;
import com.medilink.donation.exception.DonationNotFoundException;
import com.medilink.donation.exception.DonorNotEligibleException;
import com.medilink.donation.model.BloodGroup;
import com.medilink.donation.model.Donation;
import com.medilink.donation.store.memory.InMemoryDonationStore;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

class DonationServiceTest {

    private static final ZoneId TUNIS = ZoneId.of("Africa/Tunis");
    private static final Instant NOW = Instant.parse("2026-11-23T10:00:00Z");
    private static final LocalDate TODAY = LocalDate.of(2026, 11, 23);

    private InMemoryDonationStore store;
    private StockUpdater stock;
    private DonationService service;

    @BeforeEach
    void setUp() {
        store = new InMemoryDonationStore();
        stock = mock(StockUpdater.class);
        when(stock.push(any())).thenReturn(true);
        service = new DonationService(store, stock, Clock.fixed(NOW, TUNIS),
                new DonationProperties(56, 30000, 100, TUNIS));
    }

    private void donated(long donorId, long daysAgo) {
        Instant at = NOW.minus(Duration.ofDays(daysAgo));
        store.save(Donation.builder().id("d-" + donorId + "-" + daysAgo).donorId(donorId).siteId(2L)
                .bloodGroup(BloodGroup.O_NEG).quantity(1).donatedAt(at).createdAt(at).stockUpdated(true).build());
    }

    private static DonationRequest request(long donorId) {
        return new DonationRequest(donorId, 2L, BloodGroup.O_NEG, null, null, null, null, null);
    }

    @Test
    void neverDonatedIsEligibleWithNullDates() {
        assertThat(service.eligibility(5L)).isEqualTo(new EligibilityResponse(5L, true, null, null));
    }

    @Test
    void donatedFiftyFiveDaysAgoIsNotEligible() {
        donated(6L, 55);
        EligibilityResponse e = service.eligibility(6L);
        assertThat(e.eligible()).isFalse();
        assertThat(e.lastDonationDate()).isEqualTo(TODAY.minusDays(55));
        assertThat(e.nextEligibleDate()).isEqualTo(TODAY.plusDays(1));
    }

    @Test
    void donatedFiftySixDaysAgoIsEligible() {
        donated(6L, 56);
        EligibilityResponse e = service.eligibility(6L);
        assertThat(e.eligible()).isTrue();
        assertThat(e.lastDonationDate()).isEqualTo(TODAY.minusDays(56));
        assertThat(e.nextEligibleDate()).isEqualTo(TODAY);
    }

    @Test
    void eligibilityUsesTheLatestDonation() {
        donated(6L, 200);
        donated(6L, 20);
        assertThat(service.eligibility(6L).lastDonationDate()).isEqualTo(TODAY.minusDays(20));
    }

    @Test
    void donationInsideTheWindowIsRejected() {
        donated(6L, 20);
        assertThatThrownBy(() -> service.record(request(6L), "hospital"))
                .isInstanceOf(DonorNotEligibleException.class)
                .hasMessage("Donor 6 is not eligible until " + TODAY.plusDays(36));
        assertThat(store.findByDonor(6L)).hasSize(1);
        verifyNoInteractions(stock);
    }

    @Test
    void donationOnDay55IsRejectedAndOnDay56Accepted() {
        donated(7L, 55);
        assertThatThrownBy(() -> service.record(request(7L), "hospital"))
                .isInstanceOf(DonorNotEligibleException.class);
        donated(8L, 56);
        assertThat(service.record(request(8L), "hospital").donorId()).isEqualTo(8L);
    }

    @Test
    void backdatedDonationTooCloseToALaterOneIsRejected() {
        donated(6L, 10);
        DonationRequest backdated = new DonationRequest(6L, 2L, BloodGroup.O_NEG, 1, null, null,
                NOW.minus(Duration.ofDays(40)), null);
        assertThatThrownBy(() -> service.record(backdated, "hospital")).isInstanceOf(DonorNotEligibleException.class);
    }

    @Test
    void recordSavesDefaultsAndUpdatesStock() {
        DonationResponse r = service.record(new DonationRequest(5L, 2L, BloodGroup.O_NEG, null,
                "demo-o-neg-charles-nicolle", 1L, null, "ok"), "hospital");
        assertThat(r.id()).isNotBlank();
        assertThat(r.quantity()).isEqualTo(1);
        assertThat(r.donatedAt()).isEqualTo(NOW);
        assertThat(r.createdAt()).isEqualTo(NOW);
        assertThat(r.stockUpdated()).isTrue();
        assertThat(r.requestId()).isEqualTo("demo-o-neg-charles-nicolle");
        assertThat(store.findById(r.id()).orElseThrow().isStockUpdated()).isTrue();
        verify(stock).push(argThat(d -> d.getId().equals(r.id()) && d.getQuantity() == 1));
    }

    @Test
    void stockDownStillSavesWithStockUpdatedFalseThenRetrySucceeds() {
        when(stock.push(any())).thenReturn(false);
        DonationResponse r = service.record(request(5L), "hospital");
        assertThat(r.stockUpdated()).isFalse();
        assertThat(store.findById(r.id())).isPresent();

        assertThat(service.retryPendingStockUpdates()).isEqualTo(new DonationService.RetryReport(1, 0));
        assertThat(store.findById(r.id()).orElseThrow().getStockRetries()).isEqualTo(1);

        when(stock.push(any())).thenReturn(true);
        assertThat(service.retryPendingStockUpdates()).isEqualTo(new DonationService.RetryReport(1, 1));
        Donation done = store.findById(r.id()).orElseThrow();
        assertThat(done.isStockUpdated()).isTrue();
        assertThat(done.getStockRetries()).isEqualTo(1);
        assertThat(service.retryPendingStockUpdates().attempted()).isZero();
    }

    @Test
    void futureDonationIsRejected() {
        DonationRequest future = new DonationRequest(5L, 2L, BloodGroup.O_NEG, 1, null, null,
                NOW.plus(Duration.ofDays(1)), null);
        assertThatThrownBy(() -> service.record(future, "hospital")).isInstanceOf(IllegalArgumentException.class);
    }

    @Test
    void unknownIdIs404() {
        assertThatThrownBy(() -> service.getById("nope")).isInstanceOf(DonationNotFoundException.class);
    }

    @Test
    void historyIsNewestFirst() {
        donated(6L, 300);
        donated(6L, 100);
        donated(6L, 200);
        assertThat(service.byDonor(6L)).extracting(DonationResponse::id)
                .containsExactly("d-6-100", "d-6-200", "d-6-300");
        assertThat(service.bySite(2L)).hasSize(3);
    }

    @Test
    void searchFiltersByGroupSiteAndInclusiveDays() {
        donated(6L, 0);
        donated(7L, 100);
        store.save(Donation.builder().id("a-neg").donorId(9L).siteId(3L).bloodGroup(BloodGroup.A_NEG)
                .quantity(1).donatedAt(NOW).createdAt(NOW).build());

        assertThat(service.search(BloodGroup.O_NEG, null, null, null, null, 100)).hasSize(2);
        assertThat(service.search(null, 3L, null, null, null, 100)).extracting(DonationResponse::id)
                .containsExactly("a-neg");
        assertThat(service.search(BloodGroup.O_NEG, 2L, null, TODAY, TODAY, 100))
                .extracting(DonationResponse::id).containsExactly("d-6-0");
        assertThat(service.search(null, null, null, TODAY.minusDays(100), TODAY.minusDays(100), 100))
                .extracting(DonationResponse::id).containsExactly("d-7-100");
        assertThat(service.search(null, null, null, null, null, 1)).hasSize(1);
        assertThatThrownBy(() -> service.search(null, null, null, TODAY, TODAY.minusDays(1), 10))
                .isInstanceOf(IllegalArgumentException.class);
    }

    @Test
    void statsListAllGroupsInOrder() {
        donated(6L, 0);
        donated(7L, 100);
        store.save(Donation.builder().id("a-neg").donorId(9L).siteId(2L).bloodGroup(BloodGroup.A_NEG)
                .quantity(1).donatedAt(NOW).build());
        SiteStatsResponse stats = service.stats(2L);
        assertThat(stats.total()).isEqualTo(3);
        assertThat(stats.byBloodGroup()).containsEntry("O-", 2L).containsEntry("A-", 1L).containsEntry("AB+", 0L);
        assertThat(List.copyOf(stats.byBloodGroup().keySet()))
                .containsExactly("A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-");
    }
}
