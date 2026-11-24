package com.medilink.matching.client;

import org.springframework.cloud.openfeign.FeignClient;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestParam;

import java.util.List;

/** User service. The fallback answers 503 when the service is down (404 for an unknown profile). */
@FeignClient(name = "user-service", url = "${medilink.clients.user-service-url:}",
        fallbackFactory = UserClientFallbackFactory.class)
public interface UserClient {

    /** Blood groups are sent as one comma-separated parameter of labels, URL-encoded (O-%2CO%2B). */
    @GetMapping("/api/users/donors")
    ResponseEntity<List<DonorDto>> donors(@RequestParam("bloodGroups") String bloodGroups);

    /** Profile of the caller (keycloakId = token "sub"), used by the ownership rule. 404 = no profile. */
    @GetMapping("/api/users/me")
    ResponseEntity<UserDto> me();
}
