package com.medilink.request.service;

import com.medilink.request.dto.PublicNeedsSummary;
import com.medilink.request.dto.PublicNeedsSummary.Need;
import com.medilink.request.dto.PublicNeedsSummary.Site;
import com.medilink.request.model.BloodGroup;
import com.medilink.request.model.BloodRequest;
import com.medilink.request.model.RequestStatus;
import com.medilink.request.repository.BloodRequestRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.*;

/**
 * Builds the public summary of OPEN needs for the welcome page, kept in memory for {@link #TTL}
 * so that polling visitors never hit MongoDB more than once every 10 s.
 */
@Service
@RequiredArgsConstructor
public class PublicNeedsService {

    public static final Duration TTL = Duration.ofSeconds(10);

    /** Most urgent first (enum order CRITICAL > HIGH > NORMAL), then the most units. */
    static final Comparator<Need> NEED_ORDER = Comparator
            .comparing(Need::urgency)
            .thenComparing(Need::units, Comparator.reverseOrder())
            .thenComparing(Need::bloodGroup);

    /** Site whose most urgent need is the most urgent, then the most units in total, then by name. */
    static final Comparator<Site> SITE_ORDER = Comparator
            .comparing((Site s) -> s.needs().get(0).urgency())
            .thenComparing(PublicNeedsService::totalUnits, Comparator.reverseOrder())
            .thenComparing(Site::siteName, Comparator.nullsLast(Comparator.naturalOrder()));

    private final BloodRequestRepository repository;
    private final Clock clock;

    private volatile PublicNeedsSummary cached;

    public PublicNeedsSummary summary() {
        PublicNeedsSummary current = cached;
        if (isFresh(current)) {
            return current;
        }
        synchronized (this) {
            if (!isFresh(cached)) {
                cached = compute();
            }
            return cached;
        }
    }

    private boolean isFresh(PublicNeedsSummary s) {
        return s != null && clock.instant().isBefore(s.updatedAt().plus(TTL));
    }

    private PublicNeedsSummary compute() {
        List<BloodRequest> open = repository.findByStatus(RequestStatus.OPEN).stream()
                .filter(r -> r.getStatus() == RequestStatus.OPEN && r.hasPosition())
                .filter(r -> r.getBloodGroup() != null && r.getUrgency() != null)
                .toList();

        Map<SiteKey, List<BloodRequest>> bySite = new LinkedHashMap<>();
        for (BloodRequest r : open) {
            bySite.computeIfAbsent(SiteKey.of(r), k -> new ArrayList<>()).add(r);
        }

        List<Site> sites = bySite.values().stream()
                .map(PublicNeedsService::toSite)
                .sorted(SITE_ORDER)
                .toList();

        EnumMap<BloodGroup, Integer> counts = new EnumMap<>(BloodGroup.class);
        open.forEach(r -> counts.merge(r.getBloodGroup(), 1, Integer::sum));
        Map<String, Integer> byBloodGroup = new LinkedHashMap<>();
        counts.entrySet().stream()
                .sorted(Map.Entry.<BloodGroup, Integer>comparingByValue().reversed()
                        .thenComparing(Map.Entry.comparingByKey()))
                .forEach(e -> byBloodGroup.put(e.getKey().getLabel(), e.getValue()));

        return new PublicNeedsSummary(clock.instant(), open.size(), byBloodGroup, sites);
    }

    private static Site toSite(List<BloodRequest> requests) {
        BloodRequest first = requests.get(0);
        List<Need> needs = requests.stream()
                .map(r -> new Need(r.getBloodGroup(), r.getUrgency(), r.getQuantity()))
                .sorted(NEED_ORDER)
                .toList();
        return new Site(first.getSiteName(), first.getLatitude(), first.getLongitude(), needs);
    }

    private static int totalUnits(Site site) {
        return site.needs().stream().mapToInt(Need::units).sum();
    }

    /** Groups by site id when known (internal only, never serialized), else by name and position. */
    private record SiteKey(Long siteId, String name, Double latitude, Double longitude) {
        static SiteKey of(BloodRequest r) {
            return r.getSiteId() != null
                    ? new SiteKey(r.getSiteId(), null, null, null)
                    : new SiteKey(null, r.getSiteName(), r.getLatitude(), r.getLongitude());
        }
    }
}
