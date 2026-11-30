package com.medilink.stock.service;

import com.medilink.stock.dto.DonationStockRequest;
import com.medilink.stock.dto.DonationStockResponse;
import com.medilink.stock.dto.SiteStockResponse;
import com.medilink.stock.dto.StockItemResponse;
import com.medilink.stock.dto.SurplusRequest;
import com.medilink.stock.exception.InsufficientStockException;
import com.medilink.stock.exception.StockItemNotFoundException;
import com.medilink.stock.model.BloodGroup;
import com.medilink.stock.model.StockType;
import com.medilink.stock.repository.StockMovementRepository;
import com.medilink.stock.support.AbstractNeo4jTest;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;

import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.Callable;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

/** StockService against a real Neo4j (in-process harness), committed transactions. */
@SpringBootTest
class StockServiceIntegrationTest extends AbstractNeo4jTest {

    @Autowired
    StockService service;

    @Autowired
    StockMovementRepository movements;

    @Test
    void sameDonationIdTwiceIsCountedOnce() {
        DonationStockRequest donation = new DonationStockRequest("don-42", 2L, BloodGroup.O_NEG, 1, null);

        DonationStockResponse first = service.recordDonation(donation);
        DonationStockResponse second = service.recordDonation(donation);

        assertThat(first).isEqualTo(new DonationStockResponse(2L, BloodGroup.O_NEG, 1, false));
        assertThat(second).isEqualTo(new DonationStockResponse(2L, BloodGroup.O_NEG, 1, true));
        assertThat(movements.countByDonationId("don-42")).isEqualTo(1);
        assertThat(bloodQuantity(2L, BloodGroup.O_NEG)).isEqualTo(1);
    }

    @Test
    void retryWithADifferentPayloadIsStillADuplicate() {
        service.recordDonation(new DonationStockRequest("don-7", 2L, BloodGroup.O_NEG, 1, null));
        DonationStockResponse retry = service.recordDonation(
                new DonationStockRequest("don-7", 3L, BloodGroup.A_POS, 5, null));

        assertThat(retry.duplicate()).isTrue();
        assertThat(retry.siteId()).isEqualTo(2L);
        assertThat(retry.bloodGroup()).isEqualTo(BloodGroup.O_NEG);
        assertThat(service.getSiteStock(3L).items()).isEmpty();
    }

    @Test
    void differentDonationsAddUp() {
        service.recordDonation(new DonationStockRequest("don-a", 2L, BloodGroup.O_NEG, 1, null));
        DonationStockResponse r = service.recordDonation(new DonationStockRequest("don-b", 2L, BloodGroup.O_NEG, 2, null));
        assertThat(r).isEqualTo(new DonationStockResponse(2L, BloodGroup.O_NEG, 3, false));
    }

    @Test
    void concurrentRetriesOfOneDonationAreCountedOnce() throws Exception {
        DonationStockRequest donation = new DonationStockRequest("don-race", 2L, BloodGroup.O_NEG, 1, null);
        int threads = 6;
        ExecutorService pool = Executors.newFixedThreadPool(threads);
        CountDownLatch start = new CountDownLatch(1);
        List<Future<DonationStockResponse>> results = new ArrayList<>();
        try {
            for (int i = 0; i < threads; i++) {
                Callable<DonationStockResponse> call = () -> {
                    start.await();
                    return service.recordDonation(donation);
                };
                results.add(pool.submit(call));
            }
            start.countDown();
            List<DonationStockResponse> responses = new ArrayList<>();
            for (Future<DonationStockResponse> f : results) {
                responses.add(f.get());
            }
            assertThat(responses).filteredOn(r -> !r.duplicate()).hasSize(1);
            assertThat(responses).allSatisfy(r -> assertThat(r.quantity()).isEqualTo(1));
        } finally {
            pool.shutdownNow();
        }
        assertThat(movements.countByDonationId("don-race")).isEqualTo(1);
        assertThat(bloodQuantity(2L, BloodGroup.O_NEG)).isEqualTo(1);
    }

    @Test
    void consumeBeyondTheQuantityIsRefusedAndChangesNothing() {
        StockItemResponse item = service.declareSurplus(bloodSurplus(2L, BloodGroup.B_POS, 5));

        assertThatThrownBy(() -> service.consume(item.id(), 6))
                .isInstanceOf(InsufficientStockException.class)
                .hasMessageContaining("5 available, 6 requested");
        assertThat(service.getItem(item.id()).quantity()).isEqualTo(5);

        assertThat(service.consume(item.id(), 5).quantity()).isZero();
        assertThatThrownBy(() -> service.consume("nope", 1)).isInstanceOf(StockItemNotFoundException.class);
    }

    @Test
    void declareSurplusCreatesThenUpdatesTheSameItem() {
        StockItemResponse created = service.declareSurplus(new SurplusRequest(4L, "Pharmacie Centrale de Tunisie",
                StockType.MEDICINE, null, "Paracetamol 500mg", 120, null, LocalDate.of(2027, 12, 31)));
        assertThat(created.unit()).isEqualTo("boxes");
        assertThat(created.surplus()).isTrue();
        assertThat(created.siteName()).isEqualTo("Pharmacie Centrale de Tunisie");

        StockItemResponse updated = service.declareSurplus(new SurplusRequest(4L, null,
                StockType.MEDICINE, null, "Paracetamol 500mg", 80, null, null));
        assertThat(updated.id()).isEqualTo(created.id());
        assertThat(updated.quantity()).isEqualTo(80);
        assertThat(updated.expiresAt()).isEqualTo(LocalDate.of(2027, 12, 31));
        assertThat(updated.siteName()).isEqualTo("Pharmacie Centrale de Tunisie");
        assertThat(service.getSiteStock(4L).items()).hasSize(1);
        assertThat(service.movements(created.id())).hasSize(2);
    }

    @Test
    void surplusOnAnItemFedByDonationsFlagsTheSameItem() {
        service.recordDonation(new DonationStockRequest("don-s", 3L, BloodGroup.O_POS, 1, "Hôpital Abderrahmen Mami"));
        StockItemResponse surplus = service.declareSurplus(bloodSurplus(3L, BloodGroup.O_POS, 6));

        SiteStockResponse stock = service.getSiteStock(3L);
        assertThat(stock.siteName()).isEqualTo("Hôpital Abderrahmen Mami");
        assertThat(stock.items()).singleElement().satisfies(i -> {
            assertThat(i.id()).isEqualTo(surplus.id());
            assertThat(i.quantity()).isEqualTo(6);
            assertThat(i.surplus()).isTrue();
        });
    }

    @Test
    void surplusFilters() {
        service.declareSurplus(bloodSurplus(2L, BloodGroup.A_POS, 3));
        service.declareSurplus(bloodSurplus(3L, BloodGroup.O_NEG, 2));
        service.declareSurplus(new SurplusRequest(4L, null, StockType.MEDICINE, null, "Amoxicilline", 10, null, null));
        service.recordDonation(new DonationStockRequest("don-x", 2L, BloodGroup.O_NEG, 1, null)); // not a surplus

        assertThat(service.findSurplus(null, null)).hasSize(3);
        assertThat(service.findSurplus(StockType.BLOOD, null)).extracting(StockItemResponse::siteId)
                .containsExactly(2L, 3L);
        assertThat(service.findSurplus(StockType.BLOOD, BloodGroup.O_NEG)).singleElement()
                .satisfies(i -> assertThat(i.siteId()).isEqualTo(3L));
        assertThat(service.findSurplus(null, BloodGroup.O_NEG)).hasSize(1);
        assertThat(service.findSurplus(StockType.MEDICINE, BloodGroup.O_NEG)).isEmpty();
    }

    @Test
    void unknownSiteHasNoItems() {
        SiteStockResponse stock = service.getSiteStock(999L);
        assertThat(stock.siteId()).isEqualTo(999L);
        assertThat(stock.siteName()).isNull();
        assertThat(stock.items()).isEmpty();
    }

    @Test
    void siteItemsAreSortedBloodFirst() {
        service.declareSurplus(new SurplusRequest(2L, null, StockType.MEDICINE, null, "Sérum", 4, null, null));
        service.declareSurplus(bloodSurplus(2L, BloodGroup.O_NEG, 1));
        service.declareSurplus(bloodSurplus(2L, BloodGroup.A_POS, 1));

        assertThat(service.getSiteStock(2L).items())
                .extracting(i -> i.bloodGroup() != null ? i.bloodGroup().getLabel() : i.medicineName())
                .containsExactly("A+", "O-", "Sérum");
    }

    private int bloodQuantity(Long siteId, BloodGroup group) {
        return service.getSiteStock(siteId).items().stream()
                .filter(i -> i.bloodGroup() == group).mapToInt(StockItemResponse::quantity).sum();
    }

    private static SurplusRequest bloodSurplus(Long siteId, BloodGroup group, int quantity) {
        return new SurplusRequest(siteId, null, StockType.BLOOD, group, null, quantity, null, null);
    }
}
