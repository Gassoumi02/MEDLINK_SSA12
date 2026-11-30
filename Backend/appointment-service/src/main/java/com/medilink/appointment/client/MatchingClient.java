package com.medilink.appointment.client;

import org.springframework.cloud.openfeign.FeignClient;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;

/**
 * Matching service. Blank medilink.clients.matching-service-url = Eureka lookup of "matching-service";
 * a URL (tests, dev, stubs) bypasses Eureka. Failures go to {@link MatchingClientFallbackFactory}.
 */
@FeignClient(name = "matching-service", url = "${medilink.clients.matching-service-url:}",
        fallbackFactory = MatchingClientFallbackFactory.class)
public interface MatchingClient {

    @GetMapping("/api/matching/{requestId}/donors/{donorId}/notified")
    NotifiedResponse notified(@PathVariable("requestId") String requestId, @PathVariable("donorId") Long donorId);
}
