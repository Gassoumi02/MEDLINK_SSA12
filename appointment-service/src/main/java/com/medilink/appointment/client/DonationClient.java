package com.medilink.appointment.client;

import com.medilink.appointment.config.DonationFeignConfig;
import org.springframework.cloud.openfeign.FeignClient;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;

import java.util.List;

/**
 * Donation service. Blank medilink.clients.donation-service-url = Eureka lookup of "donation-service";
 * a URL bypasses Eureka. Failures go to {@link DonationClientFallbackFactory}, which throws
 * DonationRejectedException (4xx, e.g. 409 not eligible) or DonationUnavailableException (anything else).
 * <p>
 * Recording a donation is slow (Elasticsearch, then Stock synchronously), so this client has its own read
 * timeout ({@link DonationFeignConfig}) and {@code record} its own time limiter
 * (instance {@value #RECORD_INSTANCE}), both {@code medilink.clients.donation-timeout} (10 s).
 */
@FeignClient(name = "donation-service", url = "${medilink.clients.donation-service-url:}",
        configuration = DonationFeignConfig.class,
        fallbackFactory = DonationClientFallbackFactory.class)
public interface DonationClient {

    /** Circuit breaker / time limiter instance name of {@link #record}. */
    String RECORD_INSTANCE = "DonationClientrecordNewDonation";

    @PostMapping("/api/donations")
    DonationDto record(@RequestBody NewDonation donation);

    /** Donation history of a donor, newest first: used to check whether a timed-out record went through. */
    @GetMapping("/api/donations/donor/{donorId}")
    List<DonationDto> byDonor(@PathVariable("donorId") Long donorId);
}
