package com.medilink.appointment.client;

import lombok.extern.slf4j.Slf4j;
import org.springframework.cloud.openfeign.FallbackFactory;
import org.springframework.stereotype.Component;

/**
 * Matching down, too slow, erroring or circuit open: answer "unknown" (notified = null).
 * The service turns that into 503 "Booking refused: matching service unavailable, please try again later".
 */
@Slf4j
@Component
public class MatchingClientFallbackFactory implements FallbackFactory<MatchingClient> {

    @Override
    public MatchingClient create(Throwable cause) {
        return (requestId, donorId) -> {
            log.warn("Matching unavailable for request {} / donor {}: {}", requestId, donorId, cause.toString());
            return NotifiedResponse.unavailable(requestId, donorId);
        };
    }
}
