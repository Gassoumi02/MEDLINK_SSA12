package com.medilink.request.repository;

import com.medilink.request.config.DataInitializer;
import com.medilink.request.model.BloodGroup;
import com.medilink.request.model.BloodRequest;
import com.medilink.request.model.RequestStatus;
import com.medilink.request.model.Urgency;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.data.mongo.DataMongoTest;
import org.springframework.data.mongodb.core.MongoTemplate;
import org.springframework.test.context.ActiveProfiles;

import java.time.Clock;
import java.time.Instant;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;

/** Runs against a real (Flapdoodle embedded) MongoDB. */
@DataMongoTest
@ActiveProfiles("test")
class BloodRequestRepositoryTest {

    private static final Instant T0 = Instant.parse("2026-11-23T08:00:00Z");

    @Autowired
    BloodRequestRepository repository;

    @Autowired
    MongoTemplate mongoTemplate;

    @BeforeEach
    void setUp() {
        repository.deleteAll();
        repository.saveAll(List.of(
                request(2L, RequestStatus.OPEN, T0),
                request(2L, RequestStatus.FULFILLED, T0.plusSeconds(60)),
                request(2L, RequestStatus.TO_VERIFY, T0.plusSeconds(120)),
                request(3L, RequestStatus.OPEN, T0.plusSeconds(30))
        ));
    }

    @Test
    void findsByStatus() {
        assertThat(repository.findByStatus(RequestStatus.OPEN)).hasSize(2)
                .allMatch(r -> r.getStatus() == RequestStatus.OPEN);
        assertThat(repository.findByStatus(RequestStatus.TO_VERIFY)).hasSize(1);
    }

    @Test
    void findsSiteRequestsNewestFirst() {
        List<BloodRequest> site2 = repository.findBySiteIdOrderByCreatedAtDesc(2L);
        assertThat(site2).extracting(BloodRequest::getCreatedAt)
                .containsExactly(T0.plusSeconds(120), T0.plusSeconds(60), T0);
        assertThat(repository.findBySiteIdOrderByCreatedAtDesc(42L)).isEmpty();
    }

    @Test
    void generatesIdsAndKeepsEnumsAndTimestamps() {
        BloodRequest saved = repository.findByStatus(RequestStatus.TO_VERIFY).get(0);
        assertThat(saved.getId()).isNotBlank();
        BloodRequest reloaded = repository.findById(saved.getId()).orElseThrow();
        assertThat(reloaded.getBloodGroup()).isEqualTo(BloodGroup.O_NEG);
        assertThat(reloaded.getUrgency()).isEqualTo(Urgency.CRITICAL);
        assertThat(reloaded.getCreatedAt()).isEqualTo(T0.plusSeconds(120));
        assertThat(mongoTemplate.getCollectionName(BloodRequest.class)).isEqualTo("blood_requests");
    }

    @Test
    void demoDataIsLoadedOnceWithFixedId() throws Exception {
        repository.deleteAll();
        DataInitializer initializer = new DataInitializer(repository, Clock.systemUTC());
        initializer.run(null);
        initializer.run(null); // collection not empty: skipped

        assertThat(repository.count()).isEqualTo(2);
        BloodRequest demo = repository.findById(DataInitializer.DEMO_O_NEG_ID).orElseThrow();
        assertThat(demo.getSiteId()).isEqualTo(2L);
        assertThat(demo.getSiteName()).isEqualTo("Hôpital Charles Nicolle");
        assertThat(demo.getLatitude()).isEqualTo(36.8024);
        assertThat(demo.getLongitude()).isEqualTo(10.1625);
        assertThat(demo.getBloodGroup()).isEqualTo(BloodGroup.O_NEG);
        assertThat(demo.getUrgency()).isEqualTo(Urgency.CRITICAL);
        assertThat(demo.getStatus()).isEqualTo(RequestStatus.OPEN);
        BloodRequest other = repository.findById(DataInitializer.DEMO_A_POS_ID).orElseThrow();
        assertThat(other.getSiteId()).isEqualTo(3L);
        assertThat(other.getBloodGroup()).isEqualTo(BloodGroup.A_POS);
        assertThat(other.getUrgency()).isEqualTo(Urgency.NORMAL);
    }

    private static BloodRequest request(Long siteId, RequestStatus status, Instant createdAt) {
        return BloodRequest.builder().siteId(siteId).siteName("Site " + siteId).latitude(36.8).longitude(10.16)
                .bloodGroup(BloodGroup.O_NEG).quantity(2).urgency(Urgency.CRITICAL).status(status)
                .createdAt(createdAt).updatedAt(createdAt).build();
    }
}
