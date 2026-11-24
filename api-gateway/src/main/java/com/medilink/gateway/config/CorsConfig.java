package com.medilink.gateway.config;

import org.springframework.cloud.gateway.config.GlobalCorsProperties;
import org.springframework.context.annotation.Configuration;
import org.springframework.web.reactive.config.CorsRegistration;
import org.springframework.web.reactive.config.CorsRegistry;
import org.springframework.web.reactive.config.WebFluxConfigurer;

/**
 * spring.cloud.gateway.globalcors covers the routed calls. This copies the same rules to the
 * gateway's own endpoints (e.g. /api/platform/health) so the frontend can call them too.
 */
@Configuration
public class CorsConfig implements WebFluxConfigurer {

    private final GlobalCorsProperties globalCors;

    public CorsConfig(GlobalCorsProperties globalCors) {
        this.globalCors = globalCors;
    }

    @Override
    public void addCorsMappings(CorsRegistry registry) {
        globalCors.getCorsConfigurations().forEach((pattern, config) -> {
            CorsRegistration r = registry.addMapping(pattern);
            if (config.getAllowedOrigins() != null) {
                r.allowedOrigins(config.getAllowedOrigins().toArray(String[]::new));
            }
            if (config.getAllowedOriginPatterns() != null) {
                r.allowedOriginPatterns(config.getAllowedOriginPatterns().toArray(String[]::new));
            }
            if (config.getAllowedMethods() != null) {
                r.allowedMethods(config.getAllowedMethods().toArray(String[]::new));
            }
            if (config.getAllowedHeaders() != null) {
                r.allowedHeaders(config.getAllowedHeaders().toArray(String[]::new));
            }
            if (config.getExposedHeaders() != null) {
                r.exposedHeaders(config.getExposedHeaders().toArray(String[]::new));
            }
            r.allowCredentials(Boolean.TRUE.equals(config.getAllowCredentials()));
            r.maxAge(config.getMaxAge() != null ? config.getMaxAge() : 1800L);
        });
    }
}
