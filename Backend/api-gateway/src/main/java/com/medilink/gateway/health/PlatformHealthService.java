package com.medilink.gateway.health;

import com.medilink.gateway.config.MedilinkServicesProperties;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.cloud.client.discovery.ReactiveDiscoveryClient;
import org.springframework.cloud.client.loadbalancer.LoadBalanced;
import org.springframework.core.ParameterizedTypeReference;
import org.springframework.stereotype.Service;
import org.springframework.web.reactive.function.client.WebClient;
import reactor.core.publisher.Flux;
import reactor.core.publisher.Mono;

import java.util.List;
import java.util.Map;

/**
 * Calls /actuator/health of each MediLink service.
 * lb:// targets: instances counted in the registry, call through the load-balanced WebClient.
 * Static http:// targets (dev profile): called directly, 1 instance when it answers UP.
 */
@Service
public class PlatformHealthService {

    private static final ParameterizedTypeReference<Map<String, Object>> JSON_MAP = new ParameterizedTypeReference<>() { };

    private final MedilinkServicesProperties properties;
    private final ReactiveDiscoveryClient discoveryClient;
    private final WebClient plainClient;
    private final WebClient loadBalancedClient;

    public PlatformHealthService(MedilinkServicesProperties properties,
                                 ReactiveDiscoveryClient discoveryClient,
                                 WebClient.Builder webClientBuilder,
                                 @LoadBalanced @Qualifier("loadBalancedWebClientBuilder") WebClient.Builder loadBalancedBuilder) {
        this.properties = properties;
        this.discoveryClient = discoveryClient;
        this.plainClient = webClientBuilder.build();
        this.loadBalancedClient = loadBalancedBuilder.build();
    }

    public Mono<List<ServiceHealth>> platformHealth() {
        return Flux.fromArray(MedilinkServicesProperties.SERVICE_NAMES)
                .flatMapSequential(this::check)
                .collectList();
    }

    Mono<ServiceHealth> check(String service) {
        String uri = properties.uriOf(service);
        if (uri.startsWith("lb://")) {
            String serviceId = uri.substring("lb://".length());
            return discoveryClient.getInstances(serviceId).count()
                    .onErrorReturn(0L)
                    .flatMap(count -> count == 0
                            ? Mono.just(ServiceHealth.down(service))
                            : status(loadBalancedClient, "http://" + serviceId)
                                .map(s -> new ServiceHealth(service, s, "UP".equals(s) ? count.intValue() : 0)));
        }
        return status(plainClient, uri)
                .map(s -> new ServiceHealth(service, s, "UP".equals(s) ? 1 : 0));
    }

    /** Reads "status" from the health JSON, whatever the HTTP status (a DOWN service answers 503). */
    private Mono<String> status(WebClient client, String baseUrl) {
        return client.get()
                .uri(stripTrailingSlash(baseUrl) + "/actuator/health")
                .exchangeToMono(response -> response.bodyToMono(JSON_MAP))
                .map(body -> String.valueOf(body.getOrDefault("status", "DOWN")))
                .timeout(properties.getHealth().getTimeout())
                .onErrorReturn("DOWN")
                .defaultIfEmpty("DOWN");
    }

    private static String stripTrailingSlash(String url) {
        return url.endsWith("/") ? url.substring(0, url.length() - 1) : url;
    }
}
