package com.medilink.donation.service;

import com.medilink.donation.config.DonationProperties;
import com.medilink.donation.dto.DonationRequest;
import com.medilink.donation.dto.DonationResponse;
import com.medilink.donation.dto.EligibilityResponse;
import com.medilink.donation.dto.SiteStatsResponse;
import com.medilink.donation.exception.DonationNotFoundException;
import com.medilink.donation.exception.DonorNotEligibleException;
import com.medilink.donation.model.BloodGroup;
import com.medilink.donation.model.Donation;
import com.medilink.donation.store.DonationSearch;
import com.medilink.donation.store.DonationStore;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;

@Slf4j
@Service
public class DonationService {

    /** Tolerance for clocks that are slightly ahead when donatedAt is sent by a client. */
    private static final Duration FUTURE_TOLERANCE = Duration.ofMinutes(5);

    private final DonationStore store;
    private final StockUpdater stockUpdater;
    private final Clock clock;
    private final ZoneId zone;
    private final EligibilityRule rule;
    private final int retryBatch;
    private final Map<Long, Object> donorLocks = new ConcurrentHashMap<>();

    public DonationService(DonationStore store, StockUpdater stockUpdater, Clock clock, DonationProperties props) {
        this.store = store;
        this.stockUpdater = stockUpdater;
        this.clock = clock;
        this.zone = props.zone();
        this.rule = new EligibilityRule(props.minDaysBetween());
        this.retryBatch = props.stockRetryBatch();
    }

    /**
     * Records a donation: rejects it (409) if the donor gave less than min-days-between days before or after,
     * saves it, then updates Stock. Stock down → saved with stockUpdated=false, the retry job finishes the work.
     */
    public DonationResponse record(DonationRequest request, String recordedBy) {
        Instant now = clock.instant();
        Instant donatedAt = request.donatedAt() == null ? now : request.donatedAt();
        if (donatedAt.isAfter(now.plus(FUTURE_TOLERANCE))) {
            throw new IllegalArgumentException("donatedAt cannot be in the future");
        }
        LocalDate day = toDate(donatedAt);

        Donation saved;
        synchronized (donorLocks.computeIfAbsent(request.donorId(), id -> new Object())) {
            List<LocalDate> previous = store.findByDonor(request.donorId()).stream()
                    .map(d -> toDate(d.getDonatedAt())).toList();
            Optional<LocalDate> conflict = previous.stream().filter(p -> rule.tooClose(p, day))
                    .max(Comparator.naturalOrder());
            if (conflict.isPresent()) {
                throw new DonorNotEligibleException(request.donorId(), rule.nextEligibleDate(conflict.get()));
            }
            saved = store.save(Donation.builder()
                    .id(UUID.randomUUID().toString())
                    .donorId(request.donorId())
                    .siteId(request.siteId())
                    .requestId(blankToNull(request.requestId()))
                    .appointmentId(request.appointmentId())
                    .bloodGroup(request.bloodGroup())
                    .quantity(request.quantity() == null ? 1 : request.quantity())
                    .donatedAt(donatedAt)
                    .stockUpdated(false)
                    .stockRetries(0)
                    .notes(request.notes())
                    .createdAt(now)
                    .build());
        }
        log.info("Donation {} recorded by {}: donor {}, site {}, {} x{}", saved.getId(), recordedBy,
                saved.getDonorId(), saved.getSiteId(), saved.getBloodGroup(), saved.getQuantity());

        if (stockUpdater.push(saved)) {
            saved.setStockUpdated(true);
            saved = store.save(saved);
        } else {
            log.warn("Donation {} saved with stockUpdated=false, the retry job will update Stock", saved.getId());
        }
        return DonationResponse.from(saved);
    }

    public EligibilityResponse eligibility(Long donorId) {
        Optional<LocalDate> last = store.findByDonor(donorId).stream()
                .map(d -> toDate(d.getDonatedAt()))
                .max(Comparator.naturalOrder());
        if (last.isEmpty()) {
            return new EligibilityResponse(donorId, true, null, null);
        }
        LocalDate today = LocalDate.now(clock.withZone(zone));
        return new EligibilityResponse(donorId, rule.isEligible(last.get(), today), last.get(),
                rule.nextEligibleDate(last.get()));
    }

    public DonationResponse getById(String id) {
        return store.findById(id).map(DonationResponse::from)
                .orElseThrow(() -> new DonationNotFoundException(id));
    }

    public List<DonationResponse> byDonor(Long donorId) {
        return store.findByDonor(donorId).stream().map(DonationResponse::from).toList();
    }

    public List<DonationResponse> bySite(Long siteId) {
        return store.findBySite(siteId).stream().map(DonationResponse::from).toList();
    }

    /** from / to are calendar days in the service time zone, both inclusive. */
    public List<DonationResponse> search(BloodGroup bloodGroup, Long siteId, Long donorId,
                                         LocalDate from, LocalDate to, int size) {
        if (from != null && to != null && to.isBefore(from)) {
            throw new IllegalArgumentException("'to' must not be before 'from'");
        }
        DonationSearch criteria = new DonationSearch(bloodGroup, siteId, donorId,
                from == null ? null : from.atStartOfDay(zone).toInstant(),
                to == null ? null : to.plusDays(1).atStartOfDay(zone).toInstant(),
                Math.max(1, Math.min(size, DonationStore.MAX_RESULTS)));
        return store.search(criteria).stream().map(DonationResponse::from).toList();
    }

    public SiteStatsResponse stats(Long siteId) {
        Map<BloodGroup, Long> counts = store.countByBloodGroup(siteId);
        Map<String, Long> byGroup = new LinkedHashMap<>();
        long total = 0;
        for (BloodGroup group : BloodGroup.values()) {
            long n = counts.getOrDefault(group, 0L);
            byGroup.put(group.getLabel(), n);
            total += n;
        }
        return new SiteStatsResponse(siteId, total, byGroup);
    }

    /** Retries the pending stock updates (oldest first). Stock is idempotent on donationId. */
    public RetryReport retryPendingStockUpdates() {
        List<Donation> pending = store.findPendingStock(retryBatch);
        int updated = 0;
        for (Donation donation : pending) {
            if (stockUpdater.push(donation)) {
                donation.setStockUpdated(true);
                updated++;
            } else {
                donation.setStockRetries(donation.getStockRetries() + 1);
            }
            store.save(donation);
        }
        return new RetryReport(pending.size(), updated);
    }

    private LocalDate toDate(Instant instant) {
        return instant.atZone(zone).toLocalDate();
    }

    private static String blankToNull(String s) {
        return s == null || s.isBlank() ? null : s;
    }

    public record RetryReport(int attempted, int updated) {
    }
}
