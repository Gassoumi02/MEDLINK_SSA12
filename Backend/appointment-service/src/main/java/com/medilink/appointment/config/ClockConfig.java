package com.medilink.appointment.config;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

import java.time.Clock;
import java.time.ZoneId;

/** "Now" for the slot rules. Tests replace it with a fixed clock. */
@Configuration
public class ClockConfig {

    @Bean
    Clock clock(@Value("${medilink.appointments.time-zone:Africa/Tunis}") String zone) {
        return Clock.system(ZoneId.of(zone));
    }
}
