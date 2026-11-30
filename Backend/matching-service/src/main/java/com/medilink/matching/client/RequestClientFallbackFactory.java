package com.medilink.matching.client;

import lombok.extern.slf4j.Slf4j;
import org.springframework.cloud.openfeign.FallbackFactory;
import org.springframework.stereotype.Component;

@Slf4j
@Component
public class RequestClientFallbackFactory implements FallbackFactory<RequestClient> {

    @Override
    public RequestClient create(Throwable cause) {
        return id -> {
            if (!Fallbacks.isNotFound(cause)) {
                log.warn("Request service unavailable (request {}): {}", id, Fallbacks.describe(cause));
            }
            return Fallbacks.notFoundOrUnavailable(cause);
        };
    }
}
