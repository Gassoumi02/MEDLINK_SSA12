package com.medilink.request.client;

import org.springframework.cloud.openfeign.FeignClient;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;

/**
 * User service client. A blank medilink.clients.user-service-url means Eureka lookup of "user-service";
 * a non-blank url (tests, local runs, stubs) is called directly.
 */
@FeignClient(name = "user-service", url = "${medilink.clients.user-service-url:}",
        fallbackFactory = UserClientFallbackFactory.class)
public interface UserClient {

    @GetMapping("/api/users/sites/{id}/exists")
    SiteCheck siteExists(@PathVariable("id") Long id);
}
