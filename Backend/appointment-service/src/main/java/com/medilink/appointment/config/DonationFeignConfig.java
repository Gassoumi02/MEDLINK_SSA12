package com.medilink.appointment.config;

import feign.Request;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.convert.DurationStyle;
import org.springframework.cloud.openfeign.FeignBuilderCustomizer;
import org.springframework.context.annotation.Bean;

import java.time.Duration;
import java.util.concurrent.TimeUnit;

/**
 * Feign configuration of the Donation client only (referenced by {@code @FeignClient(configuration = ...)}).
 * Deliberately NOT annotated with @Configuration, so it isn't picked up by component scanning and
 * doesn't apply to the other clients.
 * <p>
 * A {@link FeignBuilderCustomizer} is applied after the {@code spring.cloud.openfeign.client.config.default}
 * properties, so it overrides their 3 s read timeout with {@code medilink.clients.donation-timeout} (10 s).
 */
@Slf4j
public class DonationFeignConfig {

    @Bean
    FeignBuilderCustomizer donationTimeouts(
            @Value("${medilink.clients.donation-timeout:10s}") String timeoutText,
            @Value("${spring.cloud.openfeign.client.config.default.connect-timeout:2000}") long connectMillis) {
        // the Feign child context has no Duration converter: parse "10s" / "10000ms" / "PT10S" like Boot does
        Duration timeout = DurationStyle.detectAndParse(timeoutText);
        return builder -> {
            log.info("Donation client: connect timeout {} ms, read timeout {} ms", connectMillis, timeout.toMillis());
            builder.options(new Request.Options(connectMillis, TimeUnit.MILLISECONDS,
                    timeout.toMillis(), TimeUnit.MILLISECONDS, true));
        };
    }
}
