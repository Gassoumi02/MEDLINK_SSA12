package com.medilink.matching.config;

import feign.FeignException;
import io.github.resilience4j.circuitbreaker.CircuitBreakerConfig;
import io.github.resilience4j.timelimiter.TimeLimiterConfig;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.cloud.circuitbreaker.resilience4j.Resilience4JCircuitBreakerFactory;
import org.springframework.cloud.circuitbreaker.resilience4j.Resilience4JConfigBuilder;
import org.springframework.cloud.client.circuitbreaker.Customizer;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

import java.time.Duration;
import java.util.concurrent.Executors;

/**
 * Default circuit breaker for every Feign client (spring.cloud.openfeign.circuitbreaker.enabled=true):
 * Resilience4j defaults, 3 s time limiter. A 404 is a normal answer ("unknown id"), not a failure,
 * so it doesn't count towards opening the circuit (the fallback still turns it into a 404 value).
 */
@Configuration
public class ResilienceConfig {

    @Bean
    Customizer<Resilience4JCircuitBreakerFactory> defaultCircuitBreaker(
            @Value("${medilink.resilience.timeout:3s}") Duration timeout) {
        return factory -> {
            factory.configureDefault(id -> new Resilience4JConfigBuilder(id)
                    .circuitBreakerConfig(CircuitBreakerConfig.custom()
                            .ignoreExceptions(FeignException.NotFound.class)
                            .build())
                    .timeLimiterConfig(TimeLimiterConfig.custom().timeoutDuration(timeout).build())
                    .build());
            factory.configureExecutorService(new RequestContextExecutorService(Executors.newCachedThreadPool()));
        };
    }
}
