package com.medilink.stock.support;

import org.neo4j.harness.Neo4j;
import org.neo4j.harness.Neo4jBuilders;

/**
 * One in-process Neo4j 5 (neo4j-harness) per JVM, shared by every test and by the dev run.
 * Bolt only (HTTP disabled), on a free port, authentication disabled, data in a temp folder.
 */
public final class EmbeddedNeo4j {

    private static Neo4j instance;

    private EmbeddedNeo4j() {
    }

    public static synchronized Neo4j get() {
        if (instance == null) {
            instance = Neo4jBuilders.newInProcessBuilder()
                    .withDisabledServer()
                    .build();
            Neo4j started = instance;
            Runtime.getRuntime().addShutdownHook(new Thread(started::close, "embedded-neo4j-shutdown"));
        }
        return instance;
    }

    public static String boltUri() {
        return get().boltURI().toString();
    }
}
