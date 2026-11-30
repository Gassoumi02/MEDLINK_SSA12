package com.medilink.matching.store;

import com.medilink.matching.model.Alert;
import com.medilink.matching.model.MatchResult;

import java.util.List;
import java.util.Optional;

/**
 * Storage of match results and donor alerts.
 * Redis ({@code medilink.store=redis}, default) or in memory ({@code medilink.store=memory}, dev and tests).
 */
public interface MatchStore {

    /** Saves (or replaces) the result of the latest matching of a request. */
    void saveResult(MatchResult result);

    Optional<MatchResult> findResult(String requestId);

    /**
     * Stores the alert unless the donor already has one for the same request.
     *
     * @return true if the alert was created, false if one already existed (idempotency)
     */
    boolean addAlertIfAbsent(Alert alert);

    /** Alerts of a donor, newest first. Empty list if none. */
    List<Alert> findAlerts(Long donorId);

    /** Marks an alert read and returns it, empty if the donor has no such alert. */
    Optional<Alert> markRead(Long donorId, String alertId);

    /** True if the donor received an alert for this request. */
    boolean hasAlert(String requestId, Long donorId);
}
