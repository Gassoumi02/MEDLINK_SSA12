package com.medilink.gateway.config;

import org.springframework.cloud.client.loadbalancer.LoadBalanced;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Primary;
import org.springframework.web.reactive.function.client.WebClient;

@Configuration
public class WebClientConfig {

    /** Plain builder (static http://host:port targets). */
    @Bean
    @Primary
    WebClient.Builder webClientBuilder() {
        return WebClient.builder();
    }

    /** Resolves http://&lt;eureka-name&gt;/... through the Spring Cloud load balancer. */
    @Bean
    @LoadBalanced
    WebClient.Builder loadBalancedWebClientBuilder() {
        return WebClient.builder();
    }
}
