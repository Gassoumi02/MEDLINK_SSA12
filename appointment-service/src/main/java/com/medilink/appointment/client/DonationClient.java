package com.medilink.appointment.client;

import org.springframework.cloud.openfeign.FeignClient;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;

/**
 * Donation service. Blank medilink.clients.donation-service-url = Eureka lookup of "donation-service";
 * a URL bypasses Eureka. Failures go to {@link DonationClientFallbackFactory}, which throws
 * DonationRejectedException (4xx, e.g. 409 not eligible) or DonationUnavailableException (anything else).
 */
@FeignClient(name = "donation-service", url = "${medilink.clients.donation-service-url:}",
        fallbackFactory = DonationClientFallbackFactory.class)
public interface DonationClient {

    @PostMapping("/api/donations")
    DonationDto record(@RequestBody NewDonation donation);
}
