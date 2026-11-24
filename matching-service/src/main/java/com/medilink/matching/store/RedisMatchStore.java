package com.medilink.matching.store;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.medilink.matching.model.Alert;
import com.medilink.matching.model.MatchResult;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.data.redis.core.HashOperations;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.stereotype.Component;

import java.time.Duration;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.Optional;

/**
 * Redis store (default). JSON values, TTL {@code medilink.store-ttl} (7 days):
 * <ul>
 *     <li>{@code match:{requestId}}: string, the latest MatchResult of the request</li>
 *     <li>{@code alerts:donor:{donorId}}: hash, field = requestId, value = Alert.
 *     HSETNX gives one alert per (request, donor) even when matchings run concurrently.</li>
 * </ul>
 */
@Component
@ConditionalOnProperty(name = "medilink.store", havingValue = "redis", matchIfMissing = true)
public class RedisMatchStore implements MatchStore {

    static final String MATCH_KEY = "match:";
    static final String ALERTS_KEY = "alerts:donor:";

    private final StringRedisTemplate redis;
    private final ObjectMapper mapper;
    private final Duration ttl;

    public RedisMatchStore(StringRedisTemplate redis, ObjectMapper mapper,
                           @Value("${medilink.store-ttl:7d}") Duration ttl) {
        this.redis = redis;
        this.mapper = mapper;
        this.ttl = ttl;
    }

    @Override
    public void saveResult(MatchResult result) {
        redis.opsForValue().set(MATCH_KEY + result.requestId(), write(result), ttl);
    }

    @Override
    public Optional<MatchResult> findResult(String requestId) {
        return Optional.ofNullable(redis.opsForValue().get(MATCH_KEY + requestId))
                .map(json -> read(json, MatchResult.class));
    }

    @Override
    public boolean addAlertIfAbsent(Alert alert) {
        String key = ALERTS_KEY + alert.donorId();
        Boolean created = hash().putIfAbsent(key, alert.requestId(), write(alert));
        redis.expire(key, ttl);
        return Boolean.TRUE.equals(created);
    }

    @Override
    public List<Alert> findAlerts(Long donorId) {
        return hash().values(ALERTS_KEY + donorId).stream()
                .map(json -> read(json, Alert.class))
                .sorted(Comparator.comparing(Alert::createdAt).reversed())
                .toList();
    }

    @Override
    public Optional<Alert> markRead(Long donorId, String alertId) {
        String key = ALERTS_KEY + donorId;
        Map<String, String> entries = hash().entries(key);
        return entries.values().stream()
                .map(json -> read(json, Alert.class))
                .filter(a -> a.id().equals(alertId))
                .findFirst()
                .map(a -> {
                    Alert read = a.markRead();
                    hash().put(key, a.requestId(), write(read));
                    return read;
                });
    }

    @Override
    public boolean hasAlert(String requestId, Long donorId) {
        return Boolean.TRUE.equals(hash().hasKey(ALERTS_KEY + donorId, requestId));
    }

    private HashOperations<String, String, String> hash() {
        return redis.opsForHash();
    }

    private String write(Object value) {
        try {
            return mapper.writeValueAsString(value);
        } catch (JsonProcessingException e) {
            throw new IllegalStateException("Cannot serialize " + value.getClass().getSimpleName(), e);
        }
    }

    private <T> T read(String json, Class<T> type) {
        try {
            return mapper.readValue(json, type);
        } catch (JsonProcessingException e) {
            throw new IllegalStateException("Cannot read " + type.getSimpleName() + " from Redis", e);
        }
    }
}
