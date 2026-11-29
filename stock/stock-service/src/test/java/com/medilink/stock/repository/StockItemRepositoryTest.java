package com.medilink.stock.repository;

import com.medilink.stock.config.Neo4jSchema;
import com.medilink.stock.model.BloodGroup;
import com.medilink.stock.model.Site;
import com.medilink.stock.model.StockItem;
import com.medilink.stock.model.StockType;
import com.medilink.stock.support.AbstractNeo4jTest;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.data.neo4j.DataNeo4jTest;
import org.springframework.context.annotation.Import;

import java.time.Instant;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;

/** Real Neo4j (in-process harness): derived queries and the Cypher writes. */
@DataNeo4jTest
@Import(Neo4jSchema.class)
class StockItemRepositoryTest extends AbstractNeo4jTest {

    @Autowired
    StockItemRepository items;

    @Autowired
    StockMovementRepository movements;

    @Autowired
    SiteRepository sites;

    private final Site charlesNicolle = new Site(2L, "Hôpital Charles Nicolle");
    private final Site pharmacie = new Site(4L, "Pharmacie Centrale de Tunisie");

    @BeforeEach
    void setUp() {
        items.saveAll(List.of(
                blood("i-o-neg", charlesNicolle, BloodGroup.O_NEG, 2, false),
                blood("i-a-pos", charlesNicolle, BloodGroup.A_POS, 8, true),
                StockItem.builder().id("i-para").site(pharmacie).type(StockType.MEDICINE)
                        .medicineName("Paracetamol 500mg").quantity(120).unit("boxes").surplus(true)
                        .updatedAt(Instant.now()).build()));
    }

    @Test
    void itemsAreLinkedToTheirSiteByHolds() {
        assertThat(items.findBySiteSiteId(2L)).extracting(StockItem::getId)
                .containsExactlyInAnyOrder("i-o-neg", "i-a-pos");
        assertThat(items.findBySiteSiteId(99L)).isEmpty();
        Long holds = neo4jClient.query("MATCH (:Site {siteId: 2})-[:HOLDS]->(i:StockItem) RETURN count(i)")
                .fetchAs(Long.class).one().orElseThrow();
        assertThat(holds).isEqualTo(2L);
        assertThat(items.findById("i-o-neg")).get()
                .extracting(i -> i.getSite().getSiteName()).isEqualTo("Hôpital Charles Nicolle");
    }

    @Test
    void findsAnItemByGroupOrMedicine() {
        assertThat(items.findBySiteSiteIdAndTypeAndBloodGroup(2L, StockType.BLOOD, BloodGroup.O_NEG))
                .get().extracting(StockItem::getId).isEqualTo("i-o-neg");
        assertThat(items.findBySiteSiteIdAndTypeAndBloodGroup(2L, StockType.BLOOD, BloodGroup.B_NEG)).isEmpty();
        assertThat(items.findBySiteSiteIdAndTypeAndMedicineName(4L, StockType.MEDICINE, "Paracetamol 500mg"))
                .get().extracting(StockItem::getId).isEqualTo("i-para");
    }

    @Test
    void surplusQueries() {
        assertThat(items.findBySurplusTrue()).extracting(StockItem::getId)
                .containsExactlyInAnyOrder("i-a-pos", "i-para");
        assertThat(items.findBySurplusTrueAndType(StockType.MEDICINE)).extracting(StockItem::getId)
                .containsExactly("i-para");
        assertThat(items.findBySurplusTrueAndTypeAndBloodGroup(StockType.BLOOD, BloodGroup.A_POS))
                .extracting(StockItem::getId).containsExactly("i-a-pos");
        assertThat(items.findBySurplusTrueAndTypeAndBloodGroup(StockType.BLOOD, BloodGroup.O_NEG)).isEmpty();
    }

    @Test
    void addDonationIncrementsTheExistingItemAndRecordsAMovement() {
        Long quantity = items.addDonation("don-1", 2L, null, "O_NEG", 1);

        assertThat(quantity).isEqualTo(3L);
        assertThat(items.findById("i-o-neg")).get().extracting(StockItem::getQuantity).isEqualTo(3);
        assertThat(items.findItemIdByDonationId("don-1")).contains("i-o-neg");
        assertThat(movements.existsByDonationId("don-1")).isTrue();
        assertThat(movements.findByItemIdNewestFirst("i-o-neg")).singleElement()
                .satisfies(m -> {
                    assertThat(m.getDelta()).isEqualTo(1);
                    assertThat(m.getReason()).isEqualTo("DONATION");
                    assertThat(m.getAt()).isNotNull();
                });
    }

    @Test
    void addDonationCreatesSiteAndItemWhenMissing() {
        Long quantity = items.addDonation("don-2", 7L, "Hôpital de Sousse", "AB_NEG", 2);

        assertThat(quantity).isEqualTo(2L);
        assertThat(sites.findById(7L)).get().extracting(Site::getSiteName).isEqualTo("Hôpital de Sousse");
        assertThat(items.findBySiteSiteIdAndTypeAndBloodGroup(7L, StockType.BLOOD, BloodGroup.AB_NEG)).get()
                .satisfies(i -> {
                    assertThat(i.getId()).isNotBlank();
                    assertThat(i.getQuantity()).isEqualTo(2);
                    assertThat(i.getUnit()).isEqualTo("units");
                    assertThat(i.isSurplus()).isFalse();
                    assertThat(i.getUpdatedAt()).isNotNull();
                });
    }

    @Test
    void consumeOnlyDecrementsWhenEnoughIsLeft() {
        assertThat(items.consume("i-a-pos", 3)).contains(5L);
        assertThat(items.consume("i-a-pos", 6)).isEmpty();
        assertThat(items.findById("i-a-pos")).get().extracting(StockItem::getQuantity).isEqualTo(5);
        assertThat(items.consume("unknown", 1)).isEmpty();
        assertThat(movements.findByItemIdNewestFirst("i-a-pos")).singleElement()
                .extracting(m -> m.getDelta()).isEqualTo(-3);
    }

    private static StockItem blood(String id, Site site, BloodGroup group, int quantity, boolean surplus) {
        return StockItem.builder().id(id).site(site).type(StockType.BLOOD).bloodGroup(group)
                .quantity(quantity).unit("units").surplus(surplus).updatedAt(Instant.now()).build();
    }
}
