package com.medilink.donation.config;

import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.boot.context.properties.bind.DefaultValue;

import java.time.ZoneId;

/**
 * medilink.donation.* settings.
 *
 * @param minDaysBetween minimum number of days between two donations of the same donor (default 56)
 * @param stockRetryMs   delay between two runs of the stock retry job (default 30 s)
 * @param stockRetryBatch maximum pending donations retried per run
 * @param zone           time zone used to turn instants into calendar days (eligibility dates, search dates)
 */
@ConfigurationProperties(prefix = "medilink.donation")
public record DonationProperties(
        @DefaultValue("56") int minDaysBetween,
        @DefaultValue("30000") long stockRetryMs,
        @DefaultValue("100") int stockRetryBatch,
        @DefaultValue("Africa/Tunis") ZoneId zone) {

    public DonationProperties {
        if (minDaysBetween < 0) {
            throw new IllegalArgumentException("medilink.donation.min-days-between must be >= 0");
        }
        if (stockRetryBatch < 1) {
            stockRetryBatch = 100;
        }
    }
}
