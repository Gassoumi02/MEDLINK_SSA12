package com.medilink.matching.store;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.SerializationFeature;
import com.fasterxml.jackson.datatype.jsr310.JavaTimeModule;
import com.medilink.matching.model.Alert;
import com.medilink.matching.model.MatchResult;
import com.medilink.matching.model.MatchedDonor;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.data.redis.core.HashOperations;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.data.redis.core.ValueOperations;

import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Map;

import static com.medilink.matching.model.BloodGroup.O_NEG;
import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;

/** Redis isn't available in CI: the template is mocked, keys, TTL and JSON are checked. */
class RedisMatchStoreTest {

    static final Duration TTL = Duration.ofDays(7);

    StringRedisTemplate redis = mock(StringRedisTemplate.class);
    @SuppressWarnings("unchecked")
    ValueOperations<String, String> values = mock(ValueOperations.class);
    @SuppressWarnings("unchecked")
    HashOperations<String, Object, Object> hashes = mock(HashOperations.class);
    ObjectMapper mapper = new ObjectMapper().registerModule(new JavaTimeModule())
            .disable(SerializationFeature.WRITE_DATES_AS_TIMESTAMPS);
    RedisMatchStore store = new RedisMatchStore(redis, mapper, TTL);

    @BeforeEach
    void setUp() {
        when(redis.opsForValue()).thenReturn(values);
        when(redis.opsForHash()).thenReturn(hashes);
    }

    @Test
    void resultIsStoredAsJsonUnderMatchKeyWithTtl() throws Exception {
        MatchResult result = new MatchResult("r1", O_NEG, List.of(O_NEG),
                List.of(new MatchedDonor(5L, "Amira", "Trabelsi", O_NEG, "Tunis", 1.75)), 1, null,
                Instant.parse("2026-11-23T10:00:00Z"));

        store.saveResult(result);

        ArgumentCaptor<String> json = ArgumentCaptor.forClass(String.class);
        verify(values).set(eq("match:r1"), json.capture(), eq(TTL));
        assertThat(json.getValue()).contains("\"bloodGroup\":\"O-\"").contains("\"matchedAt\":\"2026-11-23T10:00:00Z\"");

        when(values.get("match:r1")).thenReturn(json.getValue());
        assertThat(store.findResult("r1")).contains(result);
        assertThat(store.findResult("other")).isEmpty();
    }

    @Test
    void alertUsesHsetnxOnDonorHashKeyedByRequest() {
        Alert alert = alert("a1", "r1", "2026-11-23T10:00:00Z", false);
        when(hashes.putIfAbsent(eq("alerts:donor:5"), eq("r1"), anyString())).thenReturn(true, false);

        assertThat(store.addAlertIfAbsent(alert)).isTrue();
        assertThat(store.addAlertIfAbsent(alert)).isFalse();
        verify(redis, times(2)).expire("alerts:donor:5", TTL);
    }

    @Test
    void alertsAreReadNewestFirst() throws Exception {
        String older = mapper.writeValueAsString(alert("a1", "r1", "2026-11-23T10:00:00Z", false));
        String newer = mapper.writeValueAsString(alert("a2", "r2", "2026-11-23T11:00:00Z", false));
        when(hashes.values("alerts:donor:5")).thenReturn(List.of(older, newer));

        assertThat(store.findAlerts(5L)).extracting(Alert::id).containsExactly("a2", "a1");
    }

    @Test
    void markReadRewritesTheAlert() throws Exception {
        String json = mapper.writeValueAsString(alert("a1", "r1", "2026-11-23T10:00:00Z", false));
        when(hashes.entries("alerts:donor:5")).thenReturn(Map.of("r1", json));

        assertThat(store.markRead(5L, "a1")).hasValueSatisfying(a -> assertThat(a.read()).isTrue());
        ArgumentCaptor<Object> saved = ArgumentCaptor.forClass(Object.class);
        verify(hashes).put(eq("alerts:donor:5"), eq("r1"), saved.capture());
        assertThat((String) saved.getValue()).contains("\"read\":true");

        assertThat(store.markRead(5L, "missing")).isEmpty();
    }

    @Test
    void hasAlertChecksTheHashField() {
        when(hashes.hasKey("alerts:donor:5", "r1")).thenReturn(true);
        assertThat(store.hasAlert("r1", 5L)).isTrue();
        assertThat(store.hasAlert("r2", 5L)).isFalse();
    }

    static Alert alert(String id, String requestId, String createdAt, boolean read) {
        return new Alert(id, requestId, 5L, 2L, "Hôpital Charles Nicolle", O_NEG, "CRITICAL", 1.75,
                Instant.parse(createdAt), read);
    }
}
