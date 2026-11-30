package com.medilink.donation.config;

import com.medilink.donation.dto.EligibilityResponse;
import com.medilink.donation.model.BloodGroup;
import com.medilink.donation.model.Donation;
import com.medilink.donation.service.DonationService;
import com.medilink.donation.service.StockUpdater;
import com.medilink.donation.store.DonationStore;
import com.medilink.donation.store.memory.InMemoryDonationStore;
import org.junit.jupiter.api.Test;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.*;

class DataInitializerTest {

    private static final ZoneId TUNIS = ZoneId.of("Africa/Tunis");
    private static final Clock CLOCK = Clock.fixed(Instant.parse("2026-11-23T10:00:00Z"), TUNIS);

    @Test
    void seedsDonor6NotEligibleAndDonor9EligibleWithoutCallingStock() {
        InMemoryDonationStore store = new InMemoryDonationStore();
        StockUpdater stock = mock(StockUpdater.class);
        new DataInitializer(store, CLOCK, 1, 0).run(null);

        DonationService service = new DonationService(store, stock, CLOCK, new DonationProperties(56, 30000, 100, TUNIS));
        EligibilityResponse youssef = service.eligibility(6L);
        assertThat(youssef.eligible()).isFalse();
        assertThat(youssef.lastDonationDate()).isEqualTo(LocalDate.of(2026, 11, 3));
        assertThat(youssef.nextEligibleDate()).isEqualTo(LocalDate.of(2026, 12, 29));
        assertThat(service.eligibility(9L).eligible()).isTrue();
        assertThat(service.eligibility(5L)).isEqualTo(new EligibilityResponse(5L, true, null, null));

        Donation seed = store.findById("demo-donor-6-o-neg").orElseThrow();
        assertThat(seed.getBloodGroup()).isEqualTo(BloodGroup.O_NEG);
        assertThat(seed.getSiteId()).isEqualTo(2L);
        assertThat(seed.isStockUpdated()).isTrue();
        assertThat(store.findPendingStock(10)).isEmpty();
        verifyNoInteractions(stock);
    }

    @Test
    void skipsWhenDataExists() {
        InMemoryDonationStore store = new InMemoryDonationStore();
        DataInitializer initializer = new DataInitializer(store, CLOCK, 1, 0);
        initializer.run(null);
        initializer.run(null);
        assertThat(store.count()).isEqualTo(2);
    }

    @Test
    void retriesWhileTheStoreIsUnreachable() {
        DonationStore store = mock(DonationStore.class);
        when(store.count()).thenThrow(new RuntimeException("connection refused")).thenReturn(0L);
        new DataInitializer(store, CLOCK, 3, 0).run(null);
        verify(store, times(2)).save(any());
    }

    @Test
    void givesUpWithoutFailingTheStartup() {
        DonationStore store = mock(DonationStore.class);
        when(store.count()).thenThrow(new RuntimeException("connection refused"));
        new DataInitializer(store, CLOCK, 2, 0).run(null);
        verify(store, times(2)).count();
        verify(store, never()).save(any());
    }
}
