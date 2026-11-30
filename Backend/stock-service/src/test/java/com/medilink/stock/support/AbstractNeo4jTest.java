package com.medilink.stock.support;

import org.junit.jupiter.api.BeforeEach;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.data.neo4j.core.Neo4jClient;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;

/** Points Spring at the shared in-process Neo4j and empties the graph before each test. */
@ActiveProfiles("test")
public abstract class AbstractNeo4jTest {

    @Autowired
    protected Neo4jClient neo4jClient;

    @DynamicPropertySource
    static void neo4jProperties(DynamicPropertyRegistry registry) {
        registry.add("spring.neo4j.uri", EmbeddedNeo4j::boltUri);
        registry.add("spring.neo4j.authentication.username", () -> "");
        registry.add("spring.neo4j.authentication.password", () -> "");
    }

    @BeforeEach
    void cleanGraph() {
        neo4jClient.query("MATCH (n) DETACH DELETE n").run();
    }
}
