package com.medilink.gateway.health;

/** One line of GET /api/platform/health: {"service":"user-service","status":"UP","instances":1}. */
public record ServiceHealth(String service, String status, int instances) {

    static ServiceHealth down(String service) {
        return new ServiceHealth(service, "DOWN", 0);
    }
}
