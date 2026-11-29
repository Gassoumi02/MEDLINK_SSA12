package com.medilink.stock.repository;

import com.medilink.stock.model.StockMovement;
import org.springframework.data.neo4j.repository.Neo4jRepository;
import org.springframework.data.neo4j.repository.query.Query;

import java.util.List;

public interface StockMovementRepository extends Neo4jRepository<StockMovement, String> {

    boolean existsByDonationId(String donationId);

    long countByDonationId(String donationId);

    /** History of one item, newest first. */
    @Query("""
            MATCH (m:StockMovement)-[r:ON]->(i:StockItem {id: $itemId})
            RETURN m, collect(r), collect(i) ORDER BY m.at DESC
            """)
    List<StockMovement> findByItemIdNewestFirst(String itemId);
}
