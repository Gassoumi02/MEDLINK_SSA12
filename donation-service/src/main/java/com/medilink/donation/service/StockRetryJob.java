package com.medilink.donation.service;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/**
 * Every medilink.donation.stock-retry-ms (default 30 s), pushes the donations with stockUpdated=false to Stock
 * until it accepts them. Runs without a caller: the Feign call uses the service account token
 * (medilink.service-auth) or, if not configured, no token. It never throws, so a failing run does not stop
 * the next ones.
 */
@Slf4j
@Component
@RequiredArgsConstructor
public class StockRetryJob {

    private final DonationService service;

    @Scheduled(fixedDelayString = "${medilink.donation.stock-retry-ms:30000}",
            initialDelayString = "${medilink.donation.stock-retry-initial-delay-ms:15000}")
    public void run() {
        try {
            DonationService.RetryReport report = service.retryPendingStockUpdates();
            if (report.attempted() > 0) {
                log.info("Stock retry: {} pending, {} updated", report.attempted(), report.updated());
            }
        } catch (RuntimeException e) {
            log.warn("Stock retry job failed, next run in a moment: {}", e.getMessage());
        }
    }
}
