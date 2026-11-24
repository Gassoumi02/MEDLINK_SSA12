package com.medilink.matching.client;

import feign.FeignException;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;

/**
 * Fallback values. A fallback never throws: it answers with a status (404 or 503) that
 * {@code MatchingService} turns into the documented behaviour.
 */
final class Fallbacks {

    private Fallbacks() {
    }

    static boolean isNotFound(Throwable cause) {
        return cause instanceof FeignException fe && fe.status() == HttpStatus.NOT_FOUND.value();
    }

    static <T> ResponseEntity<T> notFoundOrUnavailable(Throwable cause) {
        return isNotFound(cause) ? ResponseEntity.notFound().build() : unavailable();
    }

    static <T> ResponseEntity<T> unavailable() {
        return ResponseEntity.status(HttpStatus.SERVICE_UNAVAILABLE).build();
    }

    static String describe(Throwable cause) {
        return cause == null ? "unknown" : cause.getClass().getSimpleName() + ": " + cause.getMessage();
    }
}
