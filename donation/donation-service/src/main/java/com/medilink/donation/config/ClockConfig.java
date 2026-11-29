package com.medilink.donation.config;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

import java.time.Clock;

@Configuration
public class ClockConfig {

    /** Injected everywhere "now" is needed, so tests can fix the date. */
    @Bean
    Clock clock(DonationProperties properties) {
        return Clock.system(properties.zone());
    }
}
