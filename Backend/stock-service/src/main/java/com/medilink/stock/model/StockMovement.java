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

/**
 * History of a stock item: {@code (:StockMovement)-[:ON]->(:StockItem)}.
 * {@code donationId} is unique (constraint), which makes donation updates idempotent.
 */
@Node("StockMovement")
@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class StockMovement {

    public static final String REASON_DONATION = "DONATION";
    public static final String REASON_CONSUMED = "CONSUMED";
    public static final String REASON_SURPLUS = "SURPLUS_DECLARED";

    @Id
    private String id;

    private String donationId;

    private int delta;

    private String reason;

    private Instant at;

    @Relationship(type = "ON", direction = Relationship.Direction.OUTGOING)
    private StockItem item;
}
