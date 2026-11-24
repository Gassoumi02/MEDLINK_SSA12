package com.medilink.stock;

import com.medilink.stock.config.DataInitializer;
import com.medilink.stock.repository.SiteRepository;
import com.medilink.stock.repository.StockItemRepository;
import com.medilink.stock.support.AbstractNeo4jTest;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;

import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;

@SpringBootTest
class StockServiceApplicationTests extends AbstractNeo4jTest {

    @Autowired
    SiteRepository siteRepository;

    @Autowired
    StockItemRepository itemRepository;

    @Test
    void contextLoadsAndConstraintsExist() {
        List<String> names = List.copyOf(neo4jClient.query("SHOW CONSTRAINTS YIELD name RETURN name")
                .fetchAs(String.class).all());
        assertThat(names).contains("site_id", "stock_item_id", "stock_movement_id", "stock_movement_donation");
    }

    @Test
    void demoDataIsLoadedOnceOnAnEmptyGraph() throws Exception {
        DataInitializer initializer = new DataInitializer(siteRepository, itemRepository);
        initializer.run(null);
        initializer.run(null); // second run: graph not empty, skipped

        assertThat(siteRepository.count()).isEqualTo(3);
        assertThat(itemRepository.count()).isEqualTo(5);
        assertThat(itemRepository.findById("demo-2-blood-o-neg")).get()
                .satisfies(i -> {
                    assertThat(i.getQuantity()).isEqualTo(2);
                    assertThat(i.getSite().getSiteId()).isEqualTo(2L);
                    assertThat(i.getSite().getSiteName()).isEqualTo("Hôpital Charles Nicolle");
                });
        assertThat(itemRepository.findBySiteSiteId(4L)).singleElement()
                .satisfies(i -> {
                    assertThat(i.getMedicineName()).isEqualTo("Paracetamol 500mg");
                    assertThat(i.getQuantity()).isEqualTo(120);
                    assertThat(i.isSurplus()).isTrue();
                });
    }
}
