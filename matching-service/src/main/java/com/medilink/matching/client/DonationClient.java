package com.medilink.matching.client;

import org.springframework.cloud.openfeign.FeignClient;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;

/** Donation service. The fallback answers 404 for an unknown donor and 503 when the service is down. */
@FeignClient(name = "donation-service", url = "${medilink.clients.donation-service-url:}",
        fallbackFactory = DonationClientFallbackFactory.class)
public interface DonationClient {

    @GetMapping("/api/donations/donor/{donorId}/eligibility")
    ResponseEntity<EligibilityDto> eligibility(@PathVariable("donorId") Long donorId);
}
