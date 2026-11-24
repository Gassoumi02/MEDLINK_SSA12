package com.medilink.matching.config;

import org.springframework.cloud.openfeign.EnableFeignClients;
import org.springframework.context.annotation.Configuration;

/**
 * Feign clients of Request, User and Donation. Kept out of the application class
 * so that @WebMvcTest slices don't try to build them.
 * Timeouts (2 s connect / 3 s read) and the circuit breaker switch are in application.yml.
 */
@Configuration
@EnableFeignClients(basePackages = "com.medilink.matching.client")
public class FeignConfig {
}
