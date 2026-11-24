package com.medilink.appointment.config;

import com.medilink.appointment.client.MatchingClient;
import feign.FeignException;
import io.github.resilience4j.circuitbreaker.CircuitBreakerConfig;
import io.github.resilience4j.timelimiter.TimeLimiterConfig;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.cloud.circuitbreaker.resilience4j.Resilience4JCircuitBreakerFactory;
import org.springframework.cloud.circuitbreaker.resilience4j.Resilience4JConfigBuilder;
import org.springframework.cloud.client.circuitbreaker.Customizer;
import org.springframework.cloud.openfeign.EnableFeignClients;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

import java.time.Duration;
import java.util.concurrent.Executors;

/**
 * OpenFeign clients (Matching, User, Donation) protected by Resilience4j (spring.cloud.openfeign.circuitbreaker.enabled=true).
 * Kept out of the main class so @WebMvcTest / @DataJpaTest slices don't load Feign.
 */
@Configuration
@EnableFeignClients(basePackageClasses = MatchingClient.class)
public class FeignConfig {

    /** Default circuit breaker + 3 s time limiter for every Feign call. */
    @Bean
    Customizer<Resilience4JCircuitBreakerFactory> defaultCircuitBreaker(
            @Value("${medilink.clients.timeout:3s}") Duration timeout) {
        return factory -> {
            factory.configureDefault(id -> new Resilience4JConfigBuilder(id)
                    // 4xx answers (404 unknown profile, 409 donor not eligible) are answers, not outages:
                    // they still reach the fallback but do not count towards opening the circuit.
                    .circuitBreakerConfig(CircuitBreakerConfig.custom()
                            .ignoreExceptions(FeignException.FeignClientException.class)
                            .build())
                    .timeLimiterConfig(TimeLimiterConfig.custom().timeoutDuration(timeout).build())
                    .build());
            // time-limiter threads get the caller's request attributes, so the token relay works there
            factory.configureExecutorService(new RequestContextExecutorService(Executors.newCachedThreadPool()));
        };
    }
}
