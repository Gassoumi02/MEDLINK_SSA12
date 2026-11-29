package com.medilink.donation.store;

import com.medilink.donation.model.BloodGroup;
import com.medilink.donation.model.Donation;

import java.util.List;
import java.util.Map;
import java.util.Optional;

/**
 * Storage of donations. Two implementations:
 * <ul>
 *   <li>{@code ElasticsearchDonationStore} (default, {@code medilink.store=elasticsearch}) for default and docker;</li>
 *   <li>{@code InMemoryDonationStore} ({@code medilink.store=memory}) for the dev profile and the tests.</li>
 * </ul>
 * Lists are sorted newest first (by {@code donatedAt}) unless stated otherwise.
 */
public interface DonationStore {

    /** Upper bound of rows returned by the list methods. */
    int MAX_RESULTS = 1000;

    /** Inserts or replaces the donation (its id must be set). */
    Donation save(Donation donation);

    Optional<Donation> findById(String id);

    List<Donation> findByDonor(Long donorId);

    List<Donation> findBySite(Long siteId);

    /** Donations whose stock update is still pending, oldest first, at most {@code limit}. */
    List<Donation> findPendingStock(int limit);

    List<Donation> search(DonationSearch criteria);

    /** Number of donations per blood group for a site (groups without donation may be missing). */
    Map<BloodGroup, Long> countByBloodGroup(Long siteId);

    long count();
}
