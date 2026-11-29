package com.medilink.donation.config;

import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Configuration;
import org.springframework.scheduling.annotation.EnableScheduling;

/** Turns on the stock retry job. Tests set medilink.scheduling.enabled=false and run the job by hand. */
@Configuration
@EnableScheduling
@ConditionalOnProperty(name = "medilink.scheduling.enabled", havingValue = "true", matchIfMissing = true)
public class SchedulingConfig {
}
