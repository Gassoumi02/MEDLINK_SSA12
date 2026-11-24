package com.medilink.donation.store.elasticsearch;

import co.elastic.clients.elasticsearch._types.aggregations.Aggregate;
import co.elastic.clients.elasticsearch._types.aggregations.Aggregation;
import co.elastic.clients.elasticsearch._types.aggregations.StringTermsBucket;
import com.medilink.donation.model.BloodGroup;
import com.medilink.donation.model.Donation;
import com.medilink.donation.store.DonationSearch;
import com.medilink.donation.store.DonationStore;
import lombok.extern.slf4j.Slf4j;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.data.elasticsearch.client.elc.ElasticsearchAggregation;
import org.springframework.data.elasticsearch.client.elc.ElasticsearchAggregations;
import org.springframework.data.elasticsearch.client.elc.NativeQuery;
import org.springframework.data.elasticsearch.core.AggregationsContainer;
import org.springframework.data.elasticsearch.core.ElasticsearchOperations;
import org.springframework.data.elasticsearch.core.IndexOperations;
import org.springframework.data.elasticsearch.core.RefreshPolicy;
import org.springframework.data.elasticsearch.core.SearchHit;
import org.springframework.data.elasticsearch.core.SearchHits;
import org.springframework.data.elasticsearch.core.query.Criteria;
import org.springframework.data.elasticsearch.core.query.CriteriaQuery;
import org.springframework.data.elasticsearch.core.query.Query;
import org.springframework.stereotype.Component;

import java.util.EnumMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;

/**
 * Spring Data Elasticsearch implementation (index "donations").
 * The index and its mapping are created on first use, so the service can start before Elasticsearch.
 * Writes use RefreshPolicy.WAIT_UNTIL: a donation is visible to the eligibility check as soon as it is saved
 * (no double donation within the refresh interval).
 */
@Slf4j
@Component
@ConditionalOnProperty(name = "medilink.store", havingValue = "elasticsearch", matchIfMissing = true)
public class ElasticsearchDonationStore implements DonationStore {

    static final String BY_BLOOD_GROUP = "byBloodGroup";

    private final ElasticsearchOperations operations;
    private final ElasticsearchOperations writeOperations;
    private volatile boolean indexReady;

    public ElasticsearchDonationStore(ElasticsearchOperations operations) {
        this.operations = operations;
        this.writeOperations = operations.withRefreshPolicy(RefreshPolicy.WAIT_UNTIL);
    }

    /** Creates the index with the mapping of {@link Donation} if it does not exist yet. */
    void ensureIndex() {
        if (indexReady) {
            return;
        }
        synchronized (this) {
            if (indexReady) {
                return;
            }
            IndexOperations indexOps = operations.indexOps(Donation.class);
            if (!indexOps.exists()) {
                indexOps.createWithMapping();
                log.info("Elasticsearch index '{}' created", Donation.INDEX);
            }
            indexReady = true;
        }
    }

    @Override
    public Donation save(Donation donation) {
        ensureIndex();
        return writeOperations.save(donation);
    }

    @Override
    public Optional<Donation> findById(String id) {
        ensureIndex();
        return Optional.ofNullable(operations.get(id, Donation.class));
    }

    @Override
    public List<Donation> findByDonor(Long donorId) {
        return find(Criteria.where("donorId").is(donorId), Sort.Direction.DESC, MAX_RESULTS);
    }

    @Override
    public List<Donation> findBySite(Long siteId) {
        return find(Criteria.where("siteId").is(siteId), Sort.Direction.DESC, MAX_RESULTS);
    }

    @Override
    public List<Donation> findPendingStock(int limit) {
        return find(Criteria.where("stockUpdated").is(false), Sort.Direction.ASC, limit);
    }

    @Override
    public List<Donation> search(DonationSearch c) {
        return find(toCriteria(c), Sort.Direction.DESC, c.size());
    }

    /** AND of the given filters; no filter → empty Criteria (match all). */
    static Criteria toCriteria(DonationSearch c) {
        Criteria criteria = null;
        if (c.bloodGroup() != null) {
            criteria = and(criteria, Criteria.where("bloodGroup").is(c.bloodGroup().name()));
        }
        if (c.siteId() != null) {
            criteria = and(criteria, Criteria.where("siteId").is(c.siteId()));
        }
        if (c.donorId() != null) {
            criteria = and(criteria, Criteria.where("donorId").is(c.donorId()));
        }
        if (c.from() != null) {
            criteria = and(criteria, Criteria.where("donatedAt").greaterThanEqual(c.from()));
        }
        if (c.to() != null) {
            criteria = and(criteria, Criteria.where("donatedAt").lessThan(c.to()));
        }
        return criteria == null ? new Criteria() : criteria;
    }

    private static Criteria and(Criteria current, Criteria next) {
        return current == null ? next : current.and(next);
    }

    @Override
    public Map<BloodGroup, Long> countByBloodGroup(Long siteId) {
        ensureIndex();
        NativeQuery query = NativeQuery.builder()
                .withQuery(q -> q.term(t -> t.field("siteId").value(siteId)))
                .withAggregation(BY_BLOOD_GROUP, Aggregation.of(a -> a.terms(t -> t.field("bloodGroup").size(16))))
                .withMaxResults(0)
                .build();
        SearchHits<Donation> hits = operations.search(query, Donation.class);
        return toCounts(hits.getAggregations());
    }

    static Map<BloodGroup, Long> toCounts(AggregationsContainer<?> container) {
        Map<BloodGroup, Long> counts = new EnumMap<>(BloodGroup.class);
        if (!(container instanceof ElasticsearchAggregations aggregations)) {
            return counts;
        }
        ElasticsearchAggregation byGroup = aggregations.get(BY_BLOOD_GROUP);
        if (byGroup == null) {
            return counts;
        }
        Aggregate aggregate = byGroup.aggregation().getAggregate();
        if (!aggregate.isSterms()) {
            return counts;
        }
        for (StringTermsBucket bucket : aggregate.sterms().buckets().array()) {
            counts.put(BloodGroup.valueOf(bucket.key().stringValue()), bucket.docCount());
        }
        return counts;
    }

    @Override
    public long count() {
        ensureIndex();
        return operations.count(Query.findAll(), Donation.class);
    }

    private List<Donation> find(Criteria criteria, Sort.Direction direction, int size) {
        ensureIndex();
        CriteriaQuery query = CriteriaQuery.builder(criteria)
                .withSort(Sort.by(direction, "donatedAt"))
                .withPageable(PageRequest.of(0, Math.max(1, Math.min(size, MAX_RESULTS))))
                .build();
        return operations.search(query, Donation.class).stream().map(SearchHit::getContent).toList();
    }
}
