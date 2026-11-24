package com.medilink.donation.client;

import lombok.extern.slf4j.Slf4j;
import org.springframework.cloud.openfeign.FallbackFactory;
import org.springframework.stereotype.Component;

/**
 * Stock down, slow (> 3 s), circuit open or error answer: never throws, returns null,
 * which {@link com.medilink.donation.service.StockUpdater} reads as "stock not updated, retry later".
 */
@Slf4j
@Component
public class StockClientFallbackFactory implements FallbackFactory<StockClient> {

    @Override
    public StockClient create(Throwable cause) {
        return request -> {
            log.warn("Stock service unavailable for donation {}: {}", request.donationId(), describe(cause));
            return null;
        };
    }

    private static String describe(Throwable cause) {
        if (cause == null) {
            return "unknown error";
        }
        String message = cause.getMessage();
        return cause.getClass().getSimpleName() + (message == null ? "" : " - " + firstLine(message));
    }

    private static String firstLine(String message) {
        int eol = message.indexOf('\n');
        return eol < 0 ? message : message.substring(0, eol);
    }
}
