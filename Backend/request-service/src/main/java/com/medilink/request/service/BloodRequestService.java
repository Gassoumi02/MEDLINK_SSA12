package com.medilink.request.service;

import com.medilink.request.client.SiteCheck;
import com.medilink.request.client.UserClient;
import com.medilink.request.dto.BloodRequestCreate;
import com.medilink.request.dto.BloodRequestResponse;
import com.medilink.request.exception.InvalidStatusException;
import com.medilink.request.exception.RequestNotFoundException;
import com.medilink.request.exception.SiteNotFoundException;
import com.medilink.request.exception.UserServiceUnavailableException;
import com.medilink.request.model.BloodRequest;
import com.medilink.request.model.RequestStatus;
import com.medilink.request.repository.BloodRequestRepository;
import com.medilink.request.security.AccessGuard;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;

import java.time.Clock;
import java.time.Instant;
import java.util.Comparator;
import java.util.List;

@Slf4j
@Service
@RequiredArgsConstructor
public class BloodRequestService {

    /** CRITICAL > HIGH > NORMAL (enum order), then the oldest first. */
    static final Comparator<BloodRequest> URGENT_ORDER = Comparator
            .comparing(BloodRequest::getUrgency)
            .thenComparing(BloodRequest::getCreatedAt, Comparator.nullsLast(Comparator.naturalOrder()));

    private final BloodRequestRepository repository;
    private final UserClient userClient;
    private final AccessGuard accessGuard;
    private final Clock clock;

    /**
     * Site verified by the User service -> OPEN with its name and position.
     * Unknown site -> 400. User service unavailable (fallback) -> saved as TO_VERIFY.
     */
    public BloodRequestResponse create(BloodRequestCreate in) {
        SiteCheck site = userClient.siteExists(in.siteId());
        BloodRequest request = BloodRequest.builder()
                .siteId(in.siteId())
                .bloodGroup(in.bloodGroup())
                .quantity(in.quantity())
                .urgency(in.urgency())
                .notes(in.notes())
                .neededBy(in.neededBy())
                .build();

        if (site.unavailable()) {
            request.setStatus(RequestStatus.TO_VERIFY);
            log.warn("User service unavailable: request for site {} saved as TO_VERIFY", in.siteId());
        } else if (!site.exists()) {
            throw new SiteNotFoundException(in.siteId());
        } else {
            applySite(request, site);
            request.setStatus(RequestStatus.OPEN);
        }

        Instant now = clock.instant();
        request.setCreatedAt(now);
        request.setUpdatedAt(now);
        BloodRequest saved = repository.save(request);
        log.info("Blood request {} ({} x{}, {}) created by {} with status {}", saved.getId(),
                saved.getBloodGroup(), saved.getQuantity(), saved.getUrgency(),
                accessGuard.currentUserName(), saved.getStatus());
        return BloodRequestResponse.from(saved);
    }

    public List<BloodRequestResponse> urgent() {
        return repository.findByStatus(RequestStatus.OPEN).stream()
                .sorted(URGENT_ORDER)
                .map(BloodRequestResponse::from)
                .toList();
    }

    public BloodRequestResponse getById(String id) {
        return BloodRequestResponse.from(find(id));
    }

    public List<BloodRequestResponse> bySite(Long siteId) {
        return repository.findBySiteIdOrderByCreatedAtDesc(siteId).stream()
                .map(BloodRequestResponse::from)
                .toList();
    }

    /**
     * Free status change, except that a request can only become OPEN once its site has been
     * verified (it needs a position for Matching): use POST /verify for TO_VERIFY requests.
     */
    public BloodRequestResponse updateStatus(String id, RequestStatus status) {
        BloodRequest request = find(id);
        if (status == RequestStatus.OPEN && !request.hasPosition()) {
            throw new InvalidStatusException("Request " + id
                    + " has no verified site position: use POST /api/requests/" + id + "/verify");
        }
        RequestStatus previous = request.getStatus();
        request.setStatus(status);
        request.setUpdatedAt(clock.instant());
        BloodRequest saved = repository.save(request);
        log.info("Blood request {} status {} -> {} by {}", id, previous, status, accessGuard.currentUserName());
        return BloodRequestResponse.from(saved);
    }

    /**
     * Re-checks a TO_VERIFY request: site exists -> OPEN with position; unknown site -> CANCELLED;
     * User service still unavailable -> stays TO_VERIFY and 503.
     */
    public BloodRequestResponse verify(String id) {
        BloodRequest request = find(id);
        if (request.getStatus() != RequestStatus.TO_VERIFY) {
            throw new InvalidStatusException("Request " + id + " is " + request.getStatus()
                    + ", only TO_VERIFY requests can be verified");
        }
        SiteCheck site = userClient.siteExists(request.getSiteId());
        if (site.unavailable()) {
            throw new UserServiceUnavailableException("Site " + request.getSiteId()
                    + " can't be verified now: user service unavailable, request " + id + " stays TO_VERIFY");
        }
        if (site.exists()) {
            applySite(request, site);
            request.setStatus(RequestStatus.OPEN);
        } else {
            request.setStatus(RequestStatus.CANCELLED);
            log.warn("Request {} cancelled: site {} not found", id, request.getSiteId());
        }
        request.setUpdatedAt(clock.instant());
        return BloodRequestResponse.from(repository.save(request));
    }

    private BloodRequest find(String id) {
        return repository.findById(id).orElseThrow(() -> new RequestNotFoundException(id));
    }

    private static void applySite(BloodRequest request, SiteCheck site) {
        request.setSiteName(site.siteName());
        request.setLatitude(site.latitude());
        request.setLongitude(site.longitude());
    }
}
