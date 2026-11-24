package com.medilink.donation.store.memory;

import com.medilink.donation.model.BloodGroup;
import com.medilink.donation.model.Donation;
import com.medilink.donation.store.DonationSearch;
import com.medilink.donation.store.DonationStore;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Component;

import java.util.Comparator;
import java.util.EnumMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.concurrent.ConcurrentHashMap;
import java.util.function.Predicate;
import java.util.stream.Collectors;

/** In-memory store (medilink.store=memory): dev profile and tests, no Elasticsearch needed. */
@Component
@ConditionalOnProperty(name = "medilink.store", havingValue = "memory")
public class InMemoryDonationStore implements DonationStore {

    private static final Comparator<Donation> NEWEST_FIRST =
            Comparator.comparing(Donation::getDonatedAt, Comparator.nullsLast(Comparator.reverseOrder()));

    private final Map<String, Donation> donations = new ConcurrentHashMap<>();

    @Override
    public Donation save(Donation donation) {
        if (donation.getId() == null) {
            throw new IllegalArgumentException("Donation id must be set before saving");
        }
        Donation copy = donation.toBuilder().build();
        donations.put(copy.getId(), copy);
        return copy.toBuilder().build();
    }

    @Override
    public Optional<Donation> findById(String id) {
        return Optional.ofNullable(donations.get(id)).map(d -> d.toBuilder().build());
    }

    @Override
    public List<Donation> findByDonor(Long donorId) {
        return list(d -> donorId.equals(d.getDonorId()), NEWEST_FIRST, MAX_RESULTS);
    }

    @Override
    public List<Donation> findBySite(Long siteId) {
        return list(d -> siteId.equals(d.getSiteId()), NEWEST_FIRST, MAX_RESULTS);
    }

    @Override
    public List<Donation> findPendingStock(int limit) {
        return list(d -> !d.isStockUpdated(), NEWEST_FIRST.reversed(), limit);
    }

    @Override
    public List<Donation> search(DonationSearch c) {
        Predicate<Donation> p = d -> (c.bloodGroup() == null || c.bloodGroup() == d.getBloodGroup())
                && (c.siteId() == null || c.siteId().equals(d.getSiteId()))
                && (c.donorId() == null || c.donorId().equals(d.getDonorId()))
                && (c.from() == null || !d.getDonatedAt().isBefore(c.from()))
                && (c.to() == null || d.getDonatedAt().isBefore(c.to()));
        return list(p, NEWEST_FIRST, c.size());
    }

    @Override
    public Map<BloodGroup, Long> countByBloodGroup(Long siteId) {
        return donations.values().stream()
                .filter(d -> siteId.equals(d.getSiteId()) && d.getBloodGroup() != null)
                .collect(Collectors.groupingBy(Donation::getBloodGroup,
                        () -> new EnumMap<>(BloodGroup.class), Collectors.counting()));
    }

    @Override
    public long count() {
        return donations.size();
    }

    private List<Donation> list(Predicate<Donation> filter, Comparator<Donation> order, int limit) {
        return donations.values().stream()
                .filter(filter)
                .sorted(order)
                .limit(Math.max(limit, 0))
                .map(d -> d.toBuilder().build())
                .toList();
    }
}
