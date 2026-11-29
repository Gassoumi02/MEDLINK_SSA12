package com.medilink.stock.config;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.InitializingBean;
import org.springframework.data.neo4j.core.Neo4jClient;
import org.springframework.stereotype.Component;

import java.util.List;

/**
 * Unique constraints, created at start-up before the web server accepts requests.
 * The one on StockMovement.donationId is what makes POST /api/stocks/blood/donations
 * idempotent even when Donation retries the same donation concurrently.
 */
@Slf4j
@Component
@RequiredArgsConstructor
public class Neo4jSchema implements InitializingBean {

    static final List<String> CONSTRAINTS = List.of(
            "CREATE CONSTRAINT site_id IF NOT EXISTS FOR (s:Site) REQUIRE s.siteId IS UNIQUE",
            "CREATE CONSTRAINT stock_item_id IF NOT EXISTS FOR (i:StockItem) REQUIRE i.id IS UNIQUE",
            "CREATE CONSTRAINT stock_movement_id IF NOT EXISTS FOR (m:StockMovement) REQUIRE m.id IS UNIQUE",
            "CREATE CONSTRAINT stock_movement_donation IF NOT EXISTS FOR (m:StockMovement) REQUIRE m.donationId IS UNIQUE"
    );

    private final Neo4jClient neo4jClient;

    @Override
    public void afterPropertiesSet() {
        CONSTRAINTS.forEach(c -> neo4jClient.query(c).run());
        log.info("Neo4j constraints checked ({})", CONSTRAINTS.size());
    }
}
