package com.medilink.request.client;

import lombok.extern.slf4j.Slf4j;
import org.springframework.cloud.openfeign.FallbackFactory;
import org.springframework.stereotype.Component;

/**
 * User service unreachable (connection refused, 5xx, timeout, open circuit):
 * answer "unavailable" instead of failing, so the request is saved as TO_VERIFY.
 */
@Slf4j
@Component
public class UserClientFallbackFactory implements FallbackFactory<UserClient> {

    @Override
    public UserClient create(Throwable cause) {
        return id -> {
            log.warn("User service unavailable while checking site {}: {}", id, cause.toString());
            return SiteCheck.unavailable(id);
        };
    }
}
