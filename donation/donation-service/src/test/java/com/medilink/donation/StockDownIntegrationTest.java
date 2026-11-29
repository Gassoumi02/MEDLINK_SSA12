package com.medilink.donation;

import com.medilink.donation.model.Donation;
import com.medilink.donation.service.StockRetryJob;
import com.medilink.donation.store.DonationStore;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;

import java.io.IOException;
import java.io.UncheckedIOException;
import java.net.ServerSocket;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatCode;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/** Stock unreachable (connection refused) and no service account configured (no token for the job). */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class StockDownIntegrationTest {

    private static final int DEAD_PORT = freePort();

    @DynamicPropertySource
    static void properties(DynamicPropertyRegistry registry) {
        registry.add("medilink.security.enabled", () -> "false");
        registry.add("medilink.clients.stock-service-url", () -> "http://localhost:" + DEAD_PORT);
        registry.add("medilink.service-auth.enabled", () -> "false");
    }

    static int freePort() {
        try (ServerSocket socket = new ServerSocket(0)) {
            return socket.getLocalPort();
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
    }

    @Autowired
    MockMvc mvc;

    @Autowired
    DonationStore store;

    @Autowired
    StockRetryJob retryJob;

    @Test
    void connectionRefusedStillReturns201WithStockUpdatedFalseAndTheJobKeepsRetrying() throws Exception {
        String body = mvc.perform(post("/api/donations").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"donorId\":5,\"siteId\":2,\"bloodGroup\":\"O-\",\"quantity\":2}"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.stockUpdated").value(false))
                .andExpect(jsonPath("$.quantity").value(2))
                .andReturn().getResponse().getContentAsString();
        String id = body.replaceAll(".*\"id\":\"([^\"]+)\".*", "$1");

        assertThatCode(retryJob::run).doesNotThrowAnyException();
        assertThatCode(retryJob::run).doesNotThrowAnyException();

        Donation pending = store.findById(id).orElseThrow();
        assertThat(pending.isStockUpdated()).isFalse();
        assertThat(pending.getStockRetries()).isEqualTo(2);
    }
}
