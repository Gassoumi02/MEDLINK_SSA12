package com.medilink.request.model;

/**
 * OPEN: site verified, position known, ready for Matching.
 * TO_VERIFY: saved while the User service was unavailable; re-check with POST /api/requests/{id}/verify.
 */
public enum RequestStatus {
    OPEN, TO_VERIFY, FULFILLED, CANCELLED
}
