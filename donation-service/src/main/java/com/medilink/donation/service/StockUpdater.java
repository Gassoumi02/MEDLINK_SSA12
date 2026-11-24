package com.medilink.donation.service;

import com.medilink.donation.client.StockClient;
import com.medilink.donation.client.StockDonationRequest;
import com.medilink.donation.client.StockDonationResponse;
import com.medilink.donation.model.Donation;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Component;

/** Sends a donation to Stock. Returns false (never throws) when Stock is unavailable. */
@Slf4j
@Component
@RequiredArgsConstructor
public class StockUpdater {

    private final StockClient stockClient;

    public boolean push(Donation donation) {
        try {
            StockDonationResponse response = stockClient.addBloodDonation(StockDonationRequest.of(donation));
            if (response == null) {
                return false; // fallback: Stock down, retried later
            }
            log.info("Stock updated for donation {}: site {} {} now {} units{}", donation.getId(),
                    response.siteId(), response.bloodGroup(), response.quantity(),
                    Boolean.TRUE.equals(response.duplicate()) ? " (already counted)" : "");
            return true;
        } catch (RuntimeException e) {
            // Only reached if the circuit breaker is not active; the fallback normally handles errors.
            log.warn("Stock update failed for donation {}: {}", donation.getId(), e.getMessage());
            return false;
        }
    }
}
