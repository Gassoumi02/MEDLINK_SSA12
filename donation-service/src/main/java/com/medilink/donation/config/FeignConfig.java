package com.medilink.donation.config;

import com.medilink.donation.security.ServiceTokenProvider;
import feign.RequestInterceptor;
import io.github.resilience4j.circuitbreaker.CircuitBreakerConfig;
import io.github.resilience4j.timelimiter.TimeLimiterConfig;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.cloud.circuitbreaker.resilience4j.Resilience4JCircuitBreakerFactory;
import org.springframework.cloud.circuitbreaker.resilience4j.Resilience4JConfigBuilder;
import org.springframework.cloud.client.circuitbreaker.Customizer;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpHeaders;
import org.springframework.web.context.request.RequestAttributes;
import org.springframework.web.context.request.RequestContextHolder;
import org.springframework.web.context.request.ServletRequestAttributes;

import java.time.Duration;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicInteger;

/**
 * OpenFeign + Resilience4j setup shared by every Feign client of this service.
 */
@Configuration
public class FeignConfig {

    /**
     * Token relay: copies the caller's Authorization header onto outgoing calls.
     * Without a caller (scheduled retry job), uses the service account token if medilink.service-auth is set,
     * else sends no Authorization header.
     */
    @Bean
    RequestInterceptor tokenRelayInterceptor(ServiceTokenProvider serviceTokens) {
        return template -> {
            if (template.headers().containsKey(HttpHeaders.AUTHORIZATION)) {
                return;
            }
            String incoming = incomingAuthorization();
            if (incoming != null) {
                template.header(HttpHeaders.AUTHORIZATION, incoming);
                return;
            }
            serviceTokens.token().ifPresent(t -> template.header(HttpHeaders.AUTHORIZATION, "Bearer " + t));
        };
    }

    static String incomingAuthorization() {
        RequestAttributes attributes = RequestContextHolder.getRequestAttributes();
        if (attributes instanceof ServletRequestAttributes servlet) {
            String header = servlet.getRequest().getHeader(HttpHeaders.AUTHORIZATION);
            return header == null || header.isBlank() ? null : header;
        }
        return null;
    }

    /**
     * Default circuit breaker + 3 s time limiter. The time limiter runs Feign calls on a worker thread,
     * so the executor copies the caller's RequestAttributes onto it: the token relay keeps working.
     */
    @Bean
    Customizer<Resilience4JCircuitBreakerFactory> defaultCircuitBreaker(
            @Value("${medilink.clients.timeout-ms:3000}") long timeoutMs) {
        ExecutorService executor = requestContextExecutor();
        return factory -> {
            factory.configureExecutorService(executor);
            factory.configureDefault(id -> new Resilience4JConfigBuilder(id)
                    .circuitBreakerConfig(CircuitBreakerConfig.ofDefaults())
                    .timeLimiterConfig(TimeLimiterConfig.custom()
                            .timeoutDuration(Duration.ofMillis(timeoutMs)).build())
                    .build());
        };
    }

    static ExecutorService requestContextExecutor() {
        AtomicInteger counter = new AtomicInteger();
        ExecutorService pool = Executors.newCachedThreadPool(r -> {
            Thread t = new Thread(r, "feign-cb-" + counter.incrementAndGet());
            t.setDaemon(true);
            return t;
        });
        return new RequestContextExecutorService(pool);
    }
}
