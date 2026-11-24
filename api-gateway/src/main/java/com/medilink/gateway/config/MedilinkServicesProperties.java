package com.medilink.gateway.config;

import org.springframework.boot.context.properties.ConfigurationProperties;

import java.time.Duration;
import java.util.LinkedHashMap;
import java.util.Map;

/**
 * medilink.services.&lt;eureka-name&gt; = lb://&lt;eureka-name&gt; (Eureka) or http://host:port (static, dev and tests).
 * The same values feed the routes and the platform health check.
 */
@ConfigurationProperties(prefix = "medilink")
public class MedilinkServicesProperties {

    /** The six MediLink services, in display order. */
    public static final String[] SERVICE_NAMES = {
            "user-service", "request-service", "appointment-service",
            "stock-service", "donation-service", "matching-service"
    };

    private Map<String, String> services = new LinkedHashMap<>();
    private Health health = new Health();

    public Map<String, String> getServices() {
        return services;
    }

    public void setServices(Map<String, String> services) {
        this.services = services;
    }

    public Health getHealth() {
        return health;
    }

    public void setHealth(Health health) {
        this.health = health;
    }

    /** Target of a service, lb://name when not configured. */
    public String uriOf(String service) {
        String uri = services.get(service);
        return uri == null || uri.isBlank() ? "lb://" + service : uri.trim();
    }

    public static class Health {
        private Duration timeout = Duration.ofSeconds(3);

        public Duration getTimeout() {
            return timeout;
        }

        public void setTimeout(Duration timeout) {
            this.timeout = timeout;
        }
    }
}
