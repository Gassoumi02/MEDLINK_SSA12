package com.medilink.matching.client;

import org.springframework.cloud.openfeign.FeignClient;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;

/**
 * Request service. A blank {@code medilink.clients.request-service-url} means Eureka lookup.
 * The fallback answers 404 when the request is unknown and 503 when the service is down.
 */
@FeignClient(name = "request-service", url = "${medilink.clients.request-service-url:}",
        fallbackFactory = RequestClientFallbackFactory.class)
public interface RequestClient {

    @GetMapping("/api/requests/{id}")
    ResponseEntity<RequestDto> getRequest(@PathVariable("id") String id);
}
