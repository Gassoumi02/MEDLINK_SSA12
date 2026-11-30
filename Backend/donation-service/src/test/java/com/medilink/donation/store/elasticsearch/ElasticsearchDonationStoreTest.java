package com.medilink.donation.store.elasticsearch;

import co.elastic.clients.elasticsearch._types.aggregations.Aggregate;
import co.elastic.clients.elasticsearch._types.aggregations.StringTermsBucket;
import com.medilink.donation.model.BloodGroup;
import com.medilink.donation.model.Donation;
import com.medilink.donation.store.DonationSearch;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.data.domain.Sort;
import org.springframework.data.elasticsearch.client.elc.ElasticsearchAggregations;
import org.springframework.data.elasticsearch.client.elc.NativeQuery;
import org.springframework.data.elasticsearch.core.ElasticsearchOperations;
import org.springframework.data.elasticsearch.core.IndexOperations;
import org.springframework.data.elasticsearch.core.RefreshPolicy;
import org.springframework.data.elasticsearch.core.SearchHit;
import org.springframework.data.elasticsearch.core.SearchHits;
import org.springframework.data.elasticsearch.core.convert.MappingElasticsearchConverter;
import org.springframework.data.elasticsearch.core.document.Document;
import org.springframework.data.elasticsearch.core.index.MappingBuilder;
import org.springframework.data.elasticsearch.core.mapping.SimpleElasticsearchMappingContext;
import org.springframework.data.elasticsearch.core.query.Criteria;
import org.springframework.data.elasticsearch.core.query.CriteriaQuery;
import org.springframework.data.elasticsearch.core.query.Query;

import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.stream.Stream;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;

/** No Elasticsearch locally: the store is tested against a mocked ElasticsearchOperations. */
class ElasticsearchDonationStoreTest {

    private static final Instant AT = Instant.parse("2026-11-03T10:15:30Z");

    private ElasticsearchOperations operations;
    private ElasticsearchOperations writeOperations;
    private IndexOperations indexOps;
    private ElasticsearchDonationStore store;

    @BeforeEach
    void setUp() {
        operations = mock(ElasticsearchOperations.class);
        writeOperations = mock(ElasticsearchOperations.class);
        indexOps = mock(IndexOperations.class);
        when(operations.withRefreshPolicy(RefreshPolicy.WAIT_UNTIL)).thenReturn(writeOperations);
        when(operations.indexOps(Donation.class)).thenReturn(indexOps);
        store = new ElasticsearchDonationStore(operations);
    }

    private static Donation donation(String id) {
        return Donation.builder().id(id).donorId(6L).siteId(2L).bloodGroup(BloodGroup.O_NEG).quantity(1)
                .donatedAt(AT).createdAt(AT).stockUpdated(false).build();
    }

    @SuppressWarnings("unchecked")
    private static SearchHits<Donation> hits(Donation... donations) {
        SearchHits<Donation> hits = mock(SearchHits.class);
        List<SearchHit<Donation>> list = Stream.of(donations).map(d -> {
            SearchHit<Donation> hit = mock(SearchHit.class);
            when(hit.getContent()).thenReturn(d);
            return hit;
        }).toList();
        when(hits.stream()).thenAnswer(i -> list.stream());
        return hits;
    }

    @Test
    void createsTheIndexWithItsMappingOnceOnFirstUse() {
        when(indexOps.exists()).thenReturn(false);
        when(writeOperations.save(any(Donation.class))).thenAnswer(i -> i.getArgument(0));

        store.save(donation("a"));
        store.save(donation("b"));

        verify(indexOps, times(1)).createWithMapping();
        verify(writeOperations, times(2)).save(any(Donation.class));
        verify(operations, never()).save(any(Donation.class));
    }

    @Test
    void doesNotRecreateAnExistingIndex() {
        when(indexOps.exists()).thenReturn(true);
        when(operations.count(any(Query.class), eq(Donation.class))).thenReturn(2L);
        assertThat(store.count()).isEqualTo(2);
        verify(indexOps, never()).createWithMapping();
    }

    @Test
    void findByDonorSortsNewestFirst() {
        when(indexOps.exists()).thenReturn(true);
        SearchHits<Donation> found = hits(donation("a"));
        when(operations.search(any(CriteriaQuery.class), eq(Donation.class))).thenReturn(found);

        assertThat(store.findByDonor(6L)).extracting(Donation::getId).containsExactly("a");

        ArgumentCaptor<CriteriaQuery> captor = ArgumentCaptor.forClass(CriteriaQuery.class);
        verify(operations).search(captor.capture(), eq(Donation.class));
        CriteriaQuery query = captor.getValue();
        assertThat(query.getCriteria().getField().getName()).isEqualTo("donorId");
        assertThat(query.getSort().getOrderFor("donatedAt").getDirection()).isEqualTo(Sort.Direction.DESC);
        assertThat(query.getPageable().getPageSize()).isEqualTo(1000);
    }

    @Test
    void pendingStockIsOldestFirstAndLimited() {
        when(indexOps.exists()).thenReturn(true);
        SearchHits<Donation> none = hits();
        when(operations.search(any(CriteriaQuery.class), eq(Donation.class))).thenReturn(none);
        store.findPendingStock(25);

        ArgumentCaptor<CriteriaQuery> captor = ArgumentCaptor.forClass(CriteriaQuery.class);
        verify(operations).search(captor.capture(), eq(Donation.class));
        assertThat(captor.getValue().getCriteria().getField().getName()).isEqualTo("stockUpdated");
        assertThat(captor.getValue().getSort().getOrderFor("donatedAt").getDirection()).isEqualTo(Sort.Direction.ASC);
        assertThat(captor.getValue().getPageable().getPageSize()).isEqualTo(25);
    }

    @Test
    void searchCriteriaUsesEveryGivenFilter() {
        Instant from = Instant.parse("2026-01-01T00:00:00Z");
        Instant to = Instant.parse("2027-01-01T00:00:00Z");
        Criteria criteria = ElasticsearchDonationStore.toCriteria(
                new DonationSearch(BloodGroup.O_NEG, 2L, null, from, to, 10));

        List<String> fields = criteria.getCriteriaChain().stream().map(c -> c.getField().getName()).toList();
        assertThat(fields).containsExactly("bloodGroup", "siteId", "donatedAt", "donatedAt");
        assertThat(criteria.getCriteriaChain().get(0).getQueryCriteriaEntries().iterator().next().getValue())
                .isEqualTo("O_NEG");
    }

    @Test
    void emptySearchHasNoFilter() {
        Criteria criteria = ElasticsearchDonationStore.toCriteria(new DonationSearch(null, null, null, null, null, 10));
        assertThat(criteria.getCriteriaChain()).allMatch(c -> c.getField() == null);
    }

    @Test
    void statsReadTheTermsAggregation() {
        when(indexOps.exists()).thenReturn(true);
        Aggregate terms = Aggregate.of(a -> a.sterms(st -> st.sumOtherDocCount(0L).buckets(b -> b.array(List.of(
                StringTermsBucket.of(x -> x.key("O_NEG").docCount(4)),
                StringTermsBucket.of(x -> x.key("A_POS").docCount(8)))))));
        SearchHits<Donation> hits = hits();
        doReturn(new ElasticsearchAggregations(Map.of(ElasticsearchDonationStore.BY_BLOOD_GROUP, terms)))
                .when(hits).getAggregations();
        when(operations.search(any(NativeQuery.class), eq(Donation.class))).thenReturn(hits);

        Map<BloodGroup, Long> counts = store.countByBloodGroup(2L);

        assertThat(counts).containsExactlyInAnyOrderEntriesOf(Map.of(BloodGroup.O_NEG, 4L, BloodGroup.A_POS, 8L));
        ArgumentCaptor<NativeQuery> captor = ArgumentCaptor.forClass(NativeQuery.class);
        verify(operations).search(captor.capture(), eq(Donation.class));
        assertThat(captor.getValue().getAggregations()).containsKey(ElasticsearchDonationStore.BY_BLOOD_GROUP);
        assertThat(captor.getValue().getMaxResults()).isZero();
    }

    @Test
    void statsWithoutAggregationsAreEmpty() {
        assertThat(ElasticsearchDonationStore.toCounts(null)).isEmpty();
    }

    // --- mapping of the Donation document (no cluster needed) ---

    @Test
    void documentRoundTripStoresEnumNameAndIsoDates() {
        SimpleElasticsearchMappingContext context = new SimpleElasticsearchMappingContext();
        MappingElasticsearchConverter converter = new MappingElasticsearchConverter(context);
        converter.afterPropertiesSet();

        Document document = Document.create();
        Donation original = donation("x").toBuilder().requestId("demo-o-neg-charles-nicolle").appointmentId(3L).build();
        converter.write(original, document);

        assertThat(document.get("bloodGroup")).isEqualTo("O_NEG");
        assertThat(document.get("donatedAt")).isEqualTo("2026-11-03T10:15:30.000Z");
        assertThat(document.get("stockUpdated")).isEqualTo(false);
        assertThat(converter.read(Donation.class, document)).isEqualTo(original);
    }

    @Test
    void indexMappingUsesKeywordDateAndLongTypes() {
        MappingElasticsearchConverter converter = new MappingElasticsearchConverter(new SimpleElasticsearchMappingContext());
        converter.afterPropertiesSet();
        String mapping = new MappingBuilder(converter).buildPropertyMapping(Donation.class);

        assertThat(mapping).contains("\"bloodGroup\":{\"type\":\"keyword\"}")
                .contains("\"requestId\":{\"type\":\"keyword\"}")
                .contains("\"donorId\":{\"type\":\"long\"}")
                .contains("\"stockUpdated\":{\"type\":\"boolean\"}")
                .containsPattern("\"donatedAt\":\\{\"type\":\"date\",\"format\":\"date_optional_time\\|\\|epoch_millis\"}");
    }
}
