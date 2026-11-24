package com.medilink.stock.model;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import org.springframework.data.neo4j.core.schema.Id;
import org.springframework.data.neo4j.core.schema.Node;

/**
 * A hospital or pharmacy, identified by its User-service id.
 * {@code (:Site)-[:HOLDS]->(:StockItem)}; the relationship is mapped on {@link StockItem#getSite()}.
 */
@Node("Site")
@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class Site {

    @Id
    private Long siteId;

    private String siteName;
}
