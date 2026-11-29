package com.medilink.stock;

import com.medilink.stock.support.EmbeddedNeo4j;
import org.springframework.boot.SpringApplication;

/**
 * Dev launcher without Docker or a Neo4j install:
 * <pre>.\mvnw.cmd spring-boot:test-run "-Dspring-boot.run.profiles=dev"</pre>
 * Starts an in-process Neo4j 5 (neo4j-harness, test classpath only, never in the jar),
 * then the real application pointed at it. Data is lost on stop; demo data is reloaded on start.
 */
public final class TestStockServiceApplication {

    private TestStockServiceApplication() {
    }

    public static void main(String[] args) {
        String uri = EmbeddedNeo4j.boltUri();
        System.setProperty("spring.neo4j.uri", uri);
        System.setProperty("spring.neo4j.authentication.username", "");
        System.setProperty("spring.neo4j.authentication.password", "");
        System.out.println("In-process Neo4j started at " + uri);
        SpringApplication.run(StockServiceApplication.class, args);
    }
}
