package com.medilink.user.model;

/**
 * Verification state of a profile.
 * Donors are ACTIVE at once. Self-registered hospitals and pharmacies wait in PENDING_VERIFICATION
 * until an admin approves (ACTIVE) or rejects (REJECTED) them.
 * Only ACTIVE users are listed as donors or answered as existing sites.
 */
public enum UserStatus {
    ACTIVE,
    PENDING_VERIFICATION,
    REJECTED
}
