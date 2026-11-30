package com.medilink.stock.model;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import org.springframework.data.neo4j.core.schema.Id;
import org.springframework.data.neo4j.core.schema.Node;
import org.springframework.data.neo4j.core.schema.Relationship;

import java.time.Instant;
import java.time.LocalDate;

/**
 * One stock line of a site: a blood group (BLOOD) or a medicine (MEDICINE).
 * A site has at most one item per (type, bloodGroup) or (type, medicineName).
 */
@Node("StockItem")
@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class StockItem {

    public static final String DEFAULT_BLOOD_UNIT = "units";
    public static final String DEFAULT_MEDICINE_UNIT = "boxes";

    /** Assigned by the service (UUID) or by Cypher randomUUID(). */
    @Id
    private String id;

    private StockType type;

    private BloodGroup bloodGroup;

    private String medicineName;

    private int quantity;

    private String unit;

    private boolean surplus;

    private LocalDate expiresAt;

    private Instant updatedAt;

    /** (:Site)-[:HOLDS]->(this) */
    @Relationship(type = "HOLDS", direction = Relationship.Direction.INCOMING)
    private Site site;
}
