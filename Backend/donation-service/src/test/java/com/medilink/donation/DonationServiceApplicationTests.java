package com.medilink.donation;

import com.medilink.donation.store.DonationStore;
import com.medilink.donation.store.elasticsearch.ElasticsearchDonationStore;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * Default wiring (medilink.store=elasticsearch, security on). Elasticsearch is not running: the context must
 * still start, because the index is only created on first use.
 */
@SpringBootTest(properties = {"medilink.store=elasticsearch", "spring.elasticsearch.uris=http://localhost:1"})
@ActiveProfiles("test")
class DonationServiceApplicationTests {

    @Autowired
    DonationStore store;

    @Test
    void contextLoadsWithTheElasticsearchStore() {
        assertThat(store).isInstanceOf(ElasticsearchDonationStore.class);
    }
}
