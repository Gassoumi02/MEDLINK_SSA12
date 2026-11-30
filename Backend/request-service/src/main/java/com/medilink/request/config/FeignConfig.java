package com.medilink.request.config;

import com.medilink.request.client.ContextPropagatingExecutorService;
import org.springframework.cloud.circuitbreaker.resilience4j.Resilience4JCircuitBreakerFactory;
import org.springframework.cloud.client.circuitbreaker.Customizer;
import org.springframework.cloud.openfeign.EnableFeignClients;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

import java.util.concurrent.Executors;

/**
 * OpenFeign clients + Resilience4j circuit breaker (spring.cloud.openfeign.circuitbreaker.enabled=true).
 * Kept out of the application class so that @WebMvcTest slices do not load Feign.
 */
@Configuration
@EnableFeignClients(basePackages = "com.medilink.request.client")
public class FeignConfig {

    /** Run circuit-breaker calls on threads that carry the caller's request and security context. */
    @Bean
    Customizer<Resilience4JCircuitBreakerFactory> contextPropagatingCircuitBreakers() {
        return factory -> {
            factory.configureExecutorService(new ContextPropagatingExecutorService(Executors.newCachedThreadPool()));
            factory.configureGroupExecutorService(
                    group -> new ContextPropagatingExecutorService(Executors.newCachedThreadPool()));
        };
    }
}
