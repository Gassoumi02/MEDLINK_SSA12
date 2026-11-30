package com.medilink.stock.config;

import com.medilink.stock.model.BloodGroup;
import com.medilink.stock.model.Site;
import com.medilink.stock.model.StockItem;
import com.medilink.stock.model.StockType;
import com.medilink.stock.repository.SiteRepository;
import com.medilink.stock.repository.StockItemRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.time.LocalDate;
import java.util.List;

import static com.medilink.stock.model.BloodGroup.*;

/**
 * Demo stock for the MediLink scenario: Charles Nicolle (site 2) is short of O- (2 units).
 * Site ids and names are the User service's demo ids. Runs only when there is no Site yet.
 * Item ids are fixed so that the README examples work.
 */
@Slf4j
@Component
@RequiredArgsConstructor
@ConditionalOnProperty(name = "medilink.demo-data.enabled", havingValue = "true", matchIfMissing = true)
public class DataInitializer implements ApplicationRunner {

    private final SiteRepository siteRepository;
    private final StockItemRepository itemRepository;

    @Override
    @Transactional
    public void run(ApplicationArguments args) {
        if (siteRepository.count() > 0) {
            log.info("Stock already present, demo data skipped");
            return;
        }
        Site charlesNicolle = new Site(2L, "Hôpital Charles Nicolle");
        Site abderrahmenMami = new Site(3L, "Hôpital Abderrahmen Mami");
        Site pharmacie = new Site(4L, "Pharmacie Centrale de Tunisie");

        List<StockItem> items = List.of(
                blood("demo-2-blood-o-neg", charlesNicolle, O_NEG, 2),
                blood("demo-2-blood-a-pos", charlesNicolle, A_POS, 8),
                blood("demo-2-blood-b-pos", charlesNicolle, B_POS, 5),
                blood("demo-3-blood-o-pos", abderrahmenMami, O_POS, 6),
                StockItem.builder().id("demo-4-medicine-paracetamol").site(pharmacie).type(StockType.MEDICINE)
                        .medicineName("Paracetamol 500mg").quantity(120).unit(StockItem.DEFAULT_MEDICINE_UNIT)
                        .surplus(true).expiresAt(LocalDate.now().plusMonths(18)).updatedAt(Instant.now()).build()
        );
        itemRepository.saveAll(items);
        log.info("Demo data loaded: 3 sites, {} stock items", items.size());
    }

    private static StockItem blood(String id, Site site, BloodGroup group, int quantity) {
        return StockItem.builder().id(id).site(site).type(StockType.BLOOD).bloodGroup(group)
                .quantity(quantity).unit(StockItem.DEFAULT_BLOOD_UNIT).surplus(false)
                .updatedAt(Instant.now()).build();
    }
}
