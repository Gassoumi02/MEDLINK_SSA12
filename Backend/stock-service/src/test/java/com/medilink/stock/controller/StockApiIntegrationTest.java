package com.medilink.stock.controller;

import com.medilink.stock.support.AbstractNeo4jTest;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.RequestPostProcessor;

import static org.hamcrest.Matchers.containsInAnyOrder;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.jwt;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/** Full stack: HTTP + security + real Neo4j. The Donation contract, called twice with the same donationId. */
@SpringBootTest
@AutoConfigureMockMvc
class StockApiIntegrationTest extends AbstractNeo4jTest {

    private static final String DONATION = """
            {"donationId":"d-2026-0001","siteId":2,"bloodGroup":"O-","quantity":1}
            """;

    @Autowired
    MockMvc mvc;

    @Test
    void donationRetriedByDonationIsCountedOnce() throws Exception {
        mvc.perform(post("/api/stocks/blood/donations").with(as("hospital"))
                        .contentType(MediaType.APPLICATION_JSON).content(DONATION))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.siteId").value(2))
                .andExpect(jsonPath("$.bloodGroup").value("O-"))
                .andExpect(jsonPath("$.quantity").value(1))
                .andExpect(jsonPath("$.duplicate").value(false));

        mvc.perform(post("/api/stocks/blood/donations").with(as("admin"))
                        .contentType(MediaType.APPLICATION_JSON).content(DONATION))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.quantity").value(1))
                .andExpect(jsonPath("$.duplicate").value(true));

        mvc.perform(get("/api/stocks/site/2").with(as("donor")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.siteId").value(2))
                .andExpect(jsonPath("$.items.length()").value(1))
                .andExpect(jsonPath("$.items[0].type").value("BLOOD"))
                .andExpect(jsonPath("$.items[0].bloodGroup").value("O-"))
                .andExpect(jsonPath("$.items[0].quantity").value(1))
                .andExpect(jsonPath("$.items[0].unit").value("units"))
                .andExpect(jsonPath("$.items[0].surplus").value(false));
    }

    @Test
    void surplusThenConsumeBeyondIs409() throws Exception {
        String body = mvc.perform(post("/api/stocks/surplus").with(as("pharmacy"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"siteId":4,"siteName":"Pharmacie Centrale de Tunisie","type":"MEDICINE",
                                 "medicineName":"Paracetamol 500mg","quantity":120,"expiresAt":"2027-12-31"}
                                """))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.surplus").value(true))
                .andExpect(jsonPath("$.unit").value("boxes"))
                .andExpect(jsonPath("$.expiresAt").value("2027-12-31"))
                .andReturn().getResponse().getContentAsString();
        String id = body.replaceAll(".*\"id\":\"([^\"]+)\".*", "$1");

        mvc.perform(get("/api/stocks/surplus").param("type", "MEDICINE").with(as("hospital")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].id").value(id))
                .andExpect(jsonPath("$[0].siteName").value("Pharmacie Centrale de Tunisie"));

        mvc.perform(patch("/api/stocks/items/{id}/consume", id).with(as("pharmacy"))
                        .contentType(MediaType.APPLICATION_JSON).content("{\"quantity\":121}"))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.title").value("Insufficient stock"))
                .andExpect(jsonPath("$.available").value(120));

        mvc.perform(patch("/api/stocks/items/{id}/consume", id).with(as("pharmacy"))
                        .contentType(MediaType.APPLICATION_JSON).content("{\"quantity\":20}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.quantity").value(100));

        mvc.perform(get("/api/stocks/items/{id}/movements", id).with(as("pharmacy")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(2))
                .andExpect(jsonPath("$[*].reason", containsInAnyOrder("SURPLUS_DECLARED", "CONSUMED")))
                .andExpect(jsonPath("$[*].delta", containsInAnyOrder(120, -20)));
    }

    private static RequestPostProcessor as(String role) {
        return jwt().jwt(j -> j.subject("kc-" + role))
                .authorities(new SimpleGrantedAuthority("ROLE_" + role.toUpperCase()));
    }
}
