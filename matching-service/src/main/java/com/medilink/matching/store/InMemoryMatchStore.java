package com.medilink.matching.store;

import com.medilink.matching.model.Alert;
import com.medilink.matching.model.MatchResult;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Component;

import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.concurrent.ConcurrentHashMap;

/** In-memory store for dev and tests ({@code medilink.store=memory}). No TTL, lost on restart. */
@Component
@ConditionalOnProperty(name = "medilink.store", havingValue = "memory")
public class InMemoryMatchStore implements MatchStore {

    private final Map<String, MatchResult> results = new ConcurrentHashMap<>();
    /** donorId -> (requestId -> alert) */
    private final Map<Long, Map<String, Alert>> alerts = new ConcurrentHashMap<>();

    @Override
    public void saveResult(MatchResult result) {
        results.put(result.requestId(), result);
    }

    @Override
    public Optional<MatchResult> findResult(String requestId) {
        return Optional.ofNullable(results.get(requestId));
    }

    @Override
    public boolean addAlertIfAbsent(Alert alert) {
        return donorAlerts(alert.donorId()).putIfAbsent(alert.requestId(), alert) == null;
    }

    @Override
    public List<Alert> findAlerts(Long donorId) {
        return donorAlerts(donorId).values().stream()
                .sorted(Comparator.comparing(Alert::createdAt).reversed())
                .toList();
    }

    @Override
    public Optional<Alert> markRead(Long donorId, String alertId) {
        Map<String, Alert> byRequest = donorAlerts(donorId);
        return byRequest.values().stream()
                .filter(a -> a.id().equals(alertId))
                .findFirst()
                .map(a -> {
                    Alert read = a.markRead();
                    byRequest.put(a.requestId(), read);
                    return read;
                });
    }

    @Override
    public boolean hasAlert(String requestId, Long donorId) {
        Map<String, Alert> byRequest = alerts.get(donorId);
        return byRequest != null && byRequest.containsKey(requestId);
    }

    private Map<String, Alert> donorAlerts(Long donorId) {
        return alerts.computeIfAbsent(donorId, id -> new ConcurrentHashMap<>());
    }
}
