package com.medilink.donation.store;

import com.medilink.donation.model.BloodGroup;

import java.time.Instant;

/**
 * Search filters, every field optional (null = no filter).
 *
 * @param from inclusive lower bound of donatedAt
 * @param to   exclusive upper bound of donatedAt
 * @param size maximum number of results
 */
public record DonationSearch(BloodGroup bloodGroup, Long siteId, Long donorId, Instant from, Instant to, int size) {
}
