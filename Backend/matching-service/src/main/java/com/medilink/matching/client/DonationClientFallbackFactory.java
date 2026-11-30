package com.medilink.matching.client;

import lombok.extern.slf4j.Slf4j;
import org.springframework.cloud.openfeign.FallbackFactory;
import org.springframework.stereotype.Component;

@Slf4j
@Component
public class DonationClientFallbackFactory implements FallbackFactory<DonationClient> {

    @Override
    public DonationClient create(Throwable cause) {
        return donorId -> {
            if (!Fallbacks.isNotFound(cause)) {
                log.warn("Donation service unavailable (donor {}): {}", donorId, Fallbacks.describe(cause));
            }
            return Fallbacks.notFoundOrUnavailable(cause);
        };
    }
}
