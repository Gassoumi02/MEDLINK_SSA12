package com.medilink.stock.repository;

import com.medilink.stock.model.Site;
import org.springframework.data.neo4j.repository.Neo4jRepository;

public interface SiteRepository extends Neo4jRepository<Site, Long> {
}
