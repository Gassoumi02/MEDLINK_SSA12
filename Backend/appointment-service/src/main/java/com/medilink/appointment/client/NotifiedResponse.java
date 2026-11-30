package com.medilink.appointment.client;

/**
 * Matching answer to GET /api/matching/{requestId}/donors/{donorId}/notified:
 * {"requestId":"...","donorId":5,"notified":true}.
 * notified == null means "unknown": Matching was unreachable and the fallback answered.
 */
public record NotifiedResponse(String requestId, Long donorId, Boolean notified) {

    public static NotifiedResponse unavailable(String requestId, Long donorId) {
        return new NotifiedResponse(requestId, donorId, null);
    }

    public boolean isUnavailable() {
        return notified == null;
    }
}
