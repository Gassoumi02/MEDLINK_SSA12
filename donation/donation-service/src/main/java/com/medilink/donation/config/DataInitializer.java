package com.medilink.donation.config;

import com.medilink.donation.model.BloodGroup;
import com.medilink.donation.model.Donation;
import com.medilink.donation.store.DonationStore;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Component;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.List;

/**
 * Demo data for the MediLink scenario, loaded only when the store is empty. Stock is NOT called for seeds
 * (stockUpdated=true): the Stock demo data already counts them.
 * <ul>
 *   <li>donor 6 (Youssef, O-) gave at site 2 twenty days ago → not eligible, so Matching proposes 5, 7, 15;</li>
 *   <li>donor 9 (Karim, A-) gave at site 3 a hundred days ago → eligible.</li>
 * </ul>
 * Elasticsearch may still be starting in docker: the load is retried a few times before giving up.
 */
@Slf4j
@Component
@ConditionalOnProperty(name = "medilink.demo-data.enabled", havingValue = "true", matchIfMissing = true)
public class DataInitializer implements ApplicationRunner {

    private final DonationStore store;
    private final Clock clock;
    private final int attempts;
    private final long retryDelayMs;

    public DataInitializer(DonationStore store, Clock clock,
                           @Value("${medilink.demo-data.attempts:20}") int attempts,
                           @Value("${medilink.demo-data.retry-delay-ms:3000}") long retryDelayMs) {
        this.store = store;
        this.clock = clock;
        this.attempts = Math.max(1, attempts);
        this.retryDelayMs = retryDelayMs;
    }

    @Override
    public void run(ApplicationArguments args) {
        for (int attempt = 1; attempt <= attempts; attempt++) {
            try {
                load();
                return;
            } catch (RuntimeException e) {
                log.warn("Demo data not loaded yet (attempt {}/{}): {}", attempt, attempts, e.getMessage());
                if (attempt < attempts && !sleep()) {
                    return;
                }
            }
        }
        log.error("Demo data skipped: the donation store is unreachable");
    }

    void load() {
        if (store.count() > 0) {
            log.info("Donations already present, demo data skipped");
            return;
        }
        Instant now = clock.instant();
        List<Donation> seeds = List.of(
                seed("demo-donor-6-o-neg", 6L, 2L, BloodGroup.O_NEG, now.minus(Duration.ofDays(20)),
                        "Demo: Youssef gave 20 days ago, not eligible yet"),
                seed("demo-donor-9-a-neg", 9L, 3L, BloodGroup.A_NEG, now.minus(Duration.ofDays(100)),
                        "Demo: Karim gave 100 days ago, eligible again"));
        seeds.forEach(store::save);
        log.info("Demo data loaded: {} donations", seeds.size());
    }

    private Donation seed(String id, Long donorId, Long siteId, BloodGroup group, Instant at, String notes) {
        return Donation.builder().id(id).donorId(donorId).siteId(siteId).bloodGroup(group).quantity(1)
                .donatedAt(at).createdAt(at).stockUpdated(true).stockRetries(0).notes(notes).build();
    }

    private boolean sleep() {
        try {
            Thread.sleep(retryDelayMs);
            return true;
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            return false;
        }
    }
}
