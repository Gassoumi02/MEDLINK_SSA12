package com.medilink.matching.model;

import java.time.Instant;
import java.util.List;

/**
 * Result of a matching run. {@code alertsSent} counts the alerts created by this run:
 * a donor already alerted for the same request is not alerted again.
 */
public record MatchResult(String requestId, BloodGroup bloodGroup, List<BloodGroup> compatibleGroups,
                          List<MatchedDonor> donors, int alertsSent, String warning, Instant matchedAt) {
}
