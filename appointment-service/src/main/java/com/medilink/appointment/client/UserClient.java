package com.medilink.appointment.client;

import org.springframework.cloud.openfeign.FeignClient;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;

/**
 * User service. Blank medilink.clients.user-service-url = Eureka lookup of "user-service";
 * a URL (tests, dev, stubs) bypasses Eureka. Failures go to {@link UserClientFallbackFactory},
 * which throws UserNotFoundException (404) or UserServiceUnavailableException (anything else).
 */
@FeignClient(name = "user-service", url = "${medilink.clients.user-service-url:}",
        fallbackFactory = UserClientFallbackFactory.class)
public interface UserClient {

    /** Profile of the caller (keycloakId = token "sub"); the caller's token is relayed. */
    @GetMapping("/api/users/me")
    UserDto me();

    @GetMapping("/api/users/{id}")
    UserDto byId(@PathVariable("id") Long id);
}
