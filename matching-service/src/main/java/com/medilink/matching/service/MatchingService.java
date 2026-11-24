package com.medilink.matching.service;

import com.medilink.matching.client.DonationClient;
import com.medilink.matching.client.DonorDto;
import com.medilink.matching.client.EligibilityDto;
import com.medilink.matching.client.RequestClient;
import com.medilink.matching.client.RequestDto;
import com.medilink.matching.client.UserClient;
import com.medilink.matching.dto.NotifiedResponse;
import com.medilink.matching.exception.MatchingPostponedException;
import com.medilink.matching.exception.NotFoundException;
import com.medilink.matching.exception.RequestNotMatchableException;
import com.medilink.matching.model.Alert;
import com.medilink.matching.model.BloodGroup;
import com.medilink.matching.model.MatchResult;
import com.medilink.matching.model.MatchedDonor;
import com.medilink.matching.store.MatchStore;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.stereotype.Service;

import java.time.Clock;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.stream.Collectors;

@Slf4j
@Service
public class MatchingService {

    public static final String DONATION_DOWN_WARNING =
            "Donation service unavailable: no donor proposed until it is back";

    private final RequestClient requestClient;
    private final UserClient userClient;
    private final DonationClient donationClient;
    private final MatchStore store;
    private final Clock clock;
    private final int maxLimit;

    @Autowired
    public MatchingService(RequestClient requestClient, UserClient userClient, DonationClient donationClient,
                           MatchStore store, @Value("${medilink.matching.max-limit:100}") int maxLimit) {
        this(requestClient, userClient, donationClient, store, Clock.systemUTC(), maxLimit);
    }

    MatchingService(RequestClient requestClient, UserClient userClient, DonationClient donationClient,
                    MatchStore store, Clock clock, int maxLimit) {
        this.requestClient = requestClient;
        this.userClient = userClient;
        this.donationClient = donationClient;
        this.store = store;
        this.clock = clock;
        this.maxLimit = maxLimit;
    }

    /**
     * Finds compatible, eligible donors nearest first, stores the result and alerts each proposed donor once.
     * Re-running for the same request replaces the result and doesn't duplicate alerts.
     */
    public MatchResult match(String requestId, int limit) {
        if (limit < 1 || limit > maxLimit) {
            throw new IllegalArgumentException("limit must be between 1 and " + maxLimit);
        }
        RequestDto request = fetchRequest(requestId);
        List<BloodGroup> compatible = BloodCompatibility.donorsFor(request.bloodGroup());
        List<Candidate> ranked = rank(request, fetchDonors(compatible), compatible);

        String warning = null;
        List<Candidate> proposed = new ArrayList<>();
        for (Candidate candidate : ranked) {
            if (proposed.size() >= limit) {
                break;
            }
            ResponseEntity<EligibilityDto> eligibility = donationClient.eligibility(candidate.donor().id());
            if (eligibility.getStatusCode().value() == HttpStatus.NOT_FOUND.value()) {
                log.info("Donor {} unknown to Donation service, not proposed", candidate.donor().id());
                continue;
            }
            if (!eligibility.getStatusCode().is2xxSuccessful() || eligibility.getBody() == null) {
                warning = DONATION_DOWN_WARNING;
                proposed.clear();
                break;
            }
            if (eligibility.getBody().eligible()) {
                proposed.add(candidate);
            }
        }

        Instant now = Instant.now(clock);
        int alertsSent = 0;
        for (Candidate c : proposed) {
            Alert alert = new Alert(UUID.randomUUID().toString(), request.id(), c.donor().id(), request.siteId(),
                    request.siteName(), request.bloodGroup(), request.urgency(), c.distanceKm(), now, false);
            if (store.addAlertIfAbsent(alert)) {
                alertsSent++;
            }
        }

        List<MatchedDonor> donors = proposed.stream()
                .map(c -> new MatchedDonor(c.donor().id(), c.donor().firstName(), c.donor().lastName(),
                        c.donor().bloodGroup(), c.donor().city(), c.distanceKm()))
                .toList();
        MatchResult result = new MatchResult(request.id(), request.bloodGroup(), compatible, donors,
                alertsSent, warning, now);
        store.saveResult(result);
        log.info("Matching {}: {} donor(s) proposed, {} new alert(s){}", request.id(), donors.size(), alertsSent,
                warning == null ? "" : " - " + warning);
        return result;
    }

    public MatchResult getResult(String requestId) {
        return store.findResult(requestId).orElseThrow(() -> NotFoundException.match(requestId));
    }

    public List<Alert> alerts(Long donorId) {
        return store.findAlerts(donorId);
    }

    public Alert markRead(Long donorId, String alertId) {
        return store.markRead(donorId, alertId).orElseThrow(() -> NotFoundException.alert(donorId, alertId));
    }

    public NotifiedResponse notified(String requestId, Long donorId) {
        return new NotifiedResponse(requestId, donorId, store.hasAlert(requestId, donorId));
    }

    private RequestDto fetchRequest(String requestId) {
        ResponseEntity<RequestDto> response = requestClient.getRequest(requestId);
        if (response.getStatusCode().value() == HttpStatus.NOT_FOUND.value()) {
            throw NotFoundException.request(requestId);
        }
        RequestDto request = response.getBody();
        if (!response.getStatusCode().is2xxSuccessful() || request == null) {
            throw new MatchingPostponedException("request");
        }
        if (!"OPEN".equalsIgnoreCase(request.status())) {
            throw new RequestNotMatchableException("Request " + requestId + " is " + request.status()
                    + ": only OPEN requests can be matched");
        }
        if (!request.hasPosition()) {
            throw new RequestNotMatchableException("Request " + requestId + " has no position yet");
        }
        if (request.bloodGroup() == null) {
            throw new RequestNotMatchableException("Request " + requestId + " has no blood group");
        }
        return request;
    }

    private List<DonorDto> fetchDonors(List<BloodGroup> groups) {
        String labels = groups.stream().map(BloodGroup::getLabel).collect(Collectors.joining(","));
        ResponseEntity<List<DonorDto>> response = userClient.donors(labels);
        if (!response.getStatusCode().is2xxSuccessful() || response.getBody() == null) {
            throw new MatchingPostponedException("user");
        }
        return response.getBody();
    }

    /** Compatible donors with a position, nearest first (ties: lowest id), one entry per donor. */
    static List<Candidate> rank(RequestDto request, List<DonorDto> donors, List<BloodGroup> compatible) {
        Map<Long, Candidate> unique = new LinkedHashMap<>();
        for (DonorDto d : donors) {
            if (d == null || d.id() == null || !d.hasPosition() || !compatible.contains(d.bloodGroup())) {
                continue;
            }
            double km = GeoDistance.haversineKm(request.latitude(), request.longitude(), d.latitude(), d.longitude());
            unique.putIfAbsent(d.id(), new Candidate(d, GeoDistance.round2(km), km));
        }
        return unique.values().stream()
                .sorted(Comparator.comparingDouble(Candidate::exactKm).thenComparingLong(Candidate::donorId))
                .toList();
    }

    record Candidate(DonorDto donor, double distanceKm, double exactKm) {
        long donorId() {
            return donor.id();
        }
    }
}
