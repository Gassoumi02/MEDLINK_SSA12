package com.medilink.gateway.health;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import reactor.core.publisher.Mono;

import java.util.List;

@Tag(name = "Platform", description = "Health of the whole platform, for the admin page")
@RestController
@RequestMapping("/api/platform")
public class PlatformHealthController {

    private final PlatformHealthService healthService;

    public PlatformHealthController(PlatformHealthService healthService) {
        this.healthService = healthService;
    }

    @Operation(summary = "Health of the 6 services (admin)",
            description = "Calls /actuator/health of each service. DOWN with 0 instances when not registered or failing.")
    @GetMapping("/health")
    public Mono<List<ServiceHealth>> health() {
        return healthService.platformHealth();
    }
}
