package com.medilink.stock.repository;

import com.medilink.stock.model.BloodGroup;
import com.medilink.stock.model.StockItem;
import com.medilink.stock.model.StockType;
import org.springframework.data.neo4j.repository.Neo4jRepository;
import org.springframework.data.neo4j.repository.query.Query;

import java.util.List;
import java.util.Optional;

public interface StockItemRepository extends Neo4jRepository<StockItem, String> {

    /** Items held by a site: (:Site {siteId})-[:HOLDS]->(i). */
    List<StockItem> findBySiteSiteId(Long siteId);

    Optional<StockItem> findBySiteSiteIdAndTypeAndBloodGroup(Long siteId, StockType type, BloodGroup bloodGroup);

    Optional<StockItem> findBySiteSiteIdAndTypeAndMedicineName(Long siteId, StockType type, String medicineName);

    List<StockItem> findBySurplusTrue();

    List<StockItem> findBySurplusTrueAndType(StockType type);

    List<StockItem> findBySurplusTrueAndTypeAndBloodGroup(StockType type, BloodGroup bloodGroup);

    /**
     * Adds a donation to the site's BLOOD item of that group (creates the Site and the item if missing)
     * and records the (:StockMovement {donationId})-[:ON]->(item). Returns the new quantity.
     * The site node is write-locked first, so concurrent donations to one site are serialized;
     * the unique constraint on StockMovement.donationId rejects a concurrent duplicate.
     */
    @Query("""
            MERGE (s:Site {siteId: $siteId})
              ON CREATE SET s.siteName = $siteName
            SET s.siteName = coalesce(s.siteName, $siteName), s.__lock = true
            REMOVE s.__lock
            MERGE (s)-[:HOLDS]->(i:StockItem {type: 'BLOOD', bloodGroup: $bloodGroup})
              ON CREATE SET i.id = randomUUID(), i.quantity = 0, i.unit = 'units', i.surplus = false
            SET i.quantity = i.quantity + $quantity, i.updatedAt = datetime()
            CREATE (:StockMovement {id: randomUUID(), donationId: $donationId, delta: $quantity,
                                    reason: 'DONATION', at: datetime()})-[:ON]->(i)
            RETURN i.quantity
            """)
    Long addDonation(String donationId, Long siteId, String siteName, String bloodGroup, int quantity);

    /**
     * Atomic decrement: locks the item, then only decrements if enough is left.
     * Returns the new quantity, or empty if the item is unknown or the stock is too low.
     */
    @Query("""
            MATCH (i:StockItem {id: $itemId})
            SET i.__lock = true
            REMOVE i.__lock
            WITH i
            WHERE i.quantity >= $quantity
            SET i.quantity = i.quantity - $quantity, i.updatedAt = datetime()
            CREATE (:StockMovement {id: randomUUID(), delta: -$quantity, reason: 'CONSUMED', at: datetime()})-[:ON]->(i)
            RETURN i.quantity
            """)
    Optional<Long> consume(String itemId, int quantity);

    /** Id of the item a donation was already counted on. */
    @Query("MATCH (:StockMovement {donationId: $donationId})-[:ON]->(i:StockItem) RETURN i.id")
    Optional<String> findItemIdByDonationId(String donationId);

    @Query("""
            MATCH (i:StockItem {id: $itemId})
            CREATE (:StockMovement {id: randomUUID(), delta: $delta, reason: $reason, at: datetime()})-[:ON]->(i)
            """)
    void logMovement(String itemId, int delta, String reason);
}
