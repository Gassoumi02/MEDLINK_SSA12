package com.medilink.donation.client;

import org.springframework.cloud.openfeign.FeignClient;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;

/**
 * Stock service (Eureka name stock-service). A non-blank medilink.clients.stock-service-url bypasses Eureka
 * (tests, stubs). Protected by a Resilience4j circuit breaker; when Stock is down the fallback returns null and
 * the donation stays "stockUpdated=false" until the retry job succeeds.
 */
@FeignClient(name = "stock-service", url = "${medilink.clients.stock-service-url:}",
        fallbackFactory = StockClientFallbackFactory.class)
public interface StockClient {

    /** Idempotent on donationId: calling it twice for the same donation does not count it twice. */
    @PostMapping("/api/stocks/blood/donations")
    StockDonationResponse addBloodDonation(@RequestBody StockDonationRequest request);
}
