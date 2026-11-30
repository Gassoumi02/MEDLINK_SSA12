package com.medilink.stock.controller;

import com.medilink.stock.config.SecurityConfig;
import com.medilink.stock.dto.DonationStockResponse;
import com.medilink.stock.dto.SiteStockResponse;
import com.medilink.stock.dto.StockItemResponse;
import com.medilink.stock.exception.InsufficientStockException;
import com.medilink.stock.exception.StockItemNotFoundException;
import com.medilink.stock.model.BloodGroup;
import com.medilink.stock.model.StockType;
import com.medilink.stock.security.AccessGuard;
import com.medilink.stock.service.StockService;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.RequestPostProcessor;

import java.time.Instant;
import java.util.List;
import java.util.Map;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.jwt;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@WebMvcTest(StockController.class)
@Import({SecurityConfig.class, AccessGuard.class})
class StockControllerTest {

    private static final String DONATION = """
            {"donationId":"d-1","siteId":2,"bloodGroup":"O-","quantity":1}
            """;
    private static final String BLOOD_SURPLUS = """
            {"siteId":2,"type":"BLOOD","bloodGroup":"A+","quantity":3}
            """;
    private static final String CONSUME = "{\"quantity\":2}";

    @Autowired
    MockMvc mvc;

    @MockitoBean
    StockService service;

    @MockitoBean
    JwtDecoder jwtDecoder;

    // ---------- 401 ----------

    @Test
    void everyApiCallWithoutTokenIs401() throws Exception {
        mvc.perform(get("/api/stocks/site/2")).andExpect(status().isUnauthorized());
        mvc.perform(get("/api/stocks/surplus")).andExpect(status().isUnauthorized());
        mvc.perform(post("/api/stocks/surplus").contentType(MediaType.APPLICATION_JSON).content(BLOOD_SURPLUS))
                .andExpect(status().isUnauthorized());
        mvc.perform(post("/api/stocks/blood/donations").contentType(MediaType.APPLICATION_JSON).content(DONATION))
                .andExpect(status().isUnauthorized());
        mvc.perform(patch("/api/stocks/items/x/consume").contentType(MediaType.APPLICATION_JSON).content(CONSUME))
                .andExpect(status().isUnauthorized());
        verifyNoInteractions(service);
    }

    @Test
    void swaggerAndHealthAreNotBlocked() throws Exception {
        mvc.perform(get("/v3/api-docs")).andExpect(r ->
                org.assertj.core.api.Assertions.assertThat(r.getResponse().getStatus()).isNotEqualTo(401));
        mvc.perform(get("/actuator/health")).andExpect(r ->
                org.assertj.core.api.Assertions.assertThat(r.getResponse().getStatus()).isNotEqualTo(401));
    }

    // ---------- reads: any authenticated role ----------

    @ParameterizedTest
    @ValueSource(strings = {"donor", "hospital", "pharmacy", "admin"})
    void readsAreOpenToEveryRole(String role) throws Exception {
        when(service.getSiteStock(2L)).thenReturn(new SiteStockResponse(2L, "Hôpital Charles Nicolle",
                List.of(item("i1", BloodGroup.O_NEG, 5, false))));
        mvc.perform(get("/api/stocks/site/2").with(as(role)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.siteId").value(2))
                .andExpect(jsonPath("$.siteName").value("Hôpital Charles Nicolle"))
                .andExpect(jsonPath("$.items[0].type").value("BLOOD"))
                .andExpect(jsonPath("$.items[0].bloodGroup").value("O-"))
                .andExpect(jsonPath("$.items[0].quantity").value(5))
                .andExpect(jsonPath("$.items[0].unit").value("units"))
                .andExpect(jsonPath("$.items[0].surplus").value(false));
        mvc.perform(get("/api/stocks/surplus").with(as(role))).andExpect(status().isOk());
    }

    // ---------- POST /surplus: hospital, pharmacy, admin ----------

    @Test
    void donorCannotDeclareSurplus() throws Exception {
        mvc.perform(post("/api/stocks/surplus").with(as("donor"))
                        .contentType(MediaType.APPLICATION_JSON).content(BLOOD_SURPLUS))
                .andExpect(status().isForbidden());
        verifyNoInteractions(service);
    }

    @ParameterizedTest
    @ValueSource(strings = {"hospital", "pharmacy", "admin"})
    void siteStaffDeclareSurplus(String role) throws Exception {
        when(service.declareSurplus(any())).thenReturn(item("i2", BloodGroup.A_POS, 3, true));
        mvc.perform(post("/api/stocks/surplus").with(as(role))
                        .contentType(MediaType.APPLICATION_JSON).content(BLOOD_SURPLUS))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.surplus").value(true))
                .andExpect(jsonPath("$.bloodGroup").value("A+"));
    }

    @Test
    void bloodSurplusWithoutBloodGroupIs400() throws Exception {
        mvc.perform(post("/api/stocks/surplus").with(as("hospital"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"siteId\":2,\"type\":\"BLOOD\",\"quantity\":3}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.title").value("Validation failed"))
                .andExpect(jsonPath("$.errors.bloodGroup").value("is required for a BLOOD item"));
        verifyNoInteractions(service);
    }

    @Test
    void medicineSurplusWithoutNameIs400() throws Exception {
        mvc.perform(post("/api/stocks/surplus").with(as("pharmacy"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"siteId\":4,\"type\":\"MEDICINE\",\"medicineName\":\" \",\"quantity\":3}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.errors.medicineName").exists());
        verifyNoInteractions(service);
    }

    @Test
    void surplusQuantityBelowOneAndMissingFieldsAre400() throws Exception {
        mvc.perform(post("/api/stocks/surplus").with(as("hospital"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"type\":\"BLOOD\",\"bloodGroup\":\"O-\",\"quantity\":0}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.errors.quantity").exists())
                .andExpect(jsonPath("$.errors.siteId").exists());
        mvc.perform(post("/api/stocks/surplus").with(as("hospital"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"siteId\":2,\"type\":\"PLASMA\",\"quantity\":1}"))
                .andExpect(status().isBadRequest());
        mvc.perform(post("/api/stocks/surplus").with(as("hospital"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(BLOOD_SURPLUS.replace("\"A+\"", "\"Z+\"")))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.detail").value(org.hamcrest.Matchers.containsString("Unknown blood group")));
        verifyNoInteractions(service);
    }

    @Test
    void surplusFilterParsesTypeAndBloodGroup() throws Exception {
        when(service.findSurplus(StockType.BLOOD, BloodGroup.O_NEG)).thenReturn(List.of(item("i3", BloodGroup.O_NEG, 2, true)));
        mvc.perform(get("/api/stocks/surplus").param("type", "BLOOD").param("bloodGroup", "O-").with(as("donor")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].id").value("i3"));

        // unencoded "+" arrives as a space
        mvc.perform(get("/api/stocks/surplus?bloodGroup=O+").with(as("donor"))).andExpect(status().isOk());
        verify(service).findSurplus(null, BloodGroup.O_POS);

        mvc.perform(get("/api/stocks/surplus").param("type", "PLASMA").with(as("donor")))
                .andExpect(status().isBadRequest());
    }

    // ---------- POST /blood/donations: hospital, admin ----------

    @ParameterizedTest
    @ValueSource(strings = {"donor", "pharmacy"})
    void onlyHospitalAndAdminRecordDonations(String role) throws Exception {
        mvc.perform(post("/api/stocks/blood/donations").with(as(role))
                        .contentType(MediaType.APPLICATION_JSON).content(DONATION))
                .andExpect(status().isForbidden());
        verifyNoInteractions(service);
    }

    @ParameterizedTest
    @ValueSource(strings = {"hospital", "admin"})
    void newDonationIs201AndDuplicateIs200(String role) throws Exception {
        when(service.recordDonation(any()))
                .thenReturn(new DonationStockResponse(2L, BloodGroup.O_NEG, 3, false))
                .thenReturn(new DonationStockResponse(2L, BloodGroup.O_NEG, 3, true));

        mvc.perform(post("/api/stocks/blood/donations").with(as(role))
                        .contentType(MediaType.APPLICATION_JSON).content(DONATION))
                .andExpect(status().isCreated())
                .andExpect(content().json("{\"siteId\":2,\"bloodGroup\":\"O-\",\"quantity\":3,\"duplicate\":false}", true));
        mvc.perform(post("/api/stocks/blood/donations").with(as(role))
                        .contentType(MediaType.APPLICATION_JSON).content(DONATION))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.duplicate").value(true));
    }

    @Test
    void donationWithoutDonationIdOrBloodGroupIs400() throws Exception {
        mvc.perform(post("/api/stocks/blood/donations").with(as("hospital"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"siteId\":2,\"quantity\":0}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.errors.donationId").exists())
                .andExpect(jsonPath("$.errors.bloodGroup").exists())
                .andExpect(jsonPath("$.errors.quantity").exists());
        verifyNoInteractions(service);
    }

    // ---------- PATCH /items/{id}/consume: hospital, pharmacy, admin ----------

    @Test
    void donorCannotConsume() throws Exception {
        mvc.perform(patch("/api/stocks/items/i1/consume").with(as("donor"))
                        .contentType(MediaType.APPLICATION_JSON).content(CONSUME))
                .andExpect(status().isForbidden());
        verifyNoInteractions(service);
    }

    @ParameterizedTest
    @ValueSource(strings = {"hospital", "pharmacy", "admin"})
    void siteStaffConsume(String role) throws Exception {
        when(service.consume("i1", 2)).thenReturn(item("i1", BloodGroup.O_NEG, 3, false));
        mvc.perform(patch("/api/stocks/items/i1/consume").with(as(role))
                        .contentType(MediaType.APPLICATION_JSON).content(CONSUME))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.quantity").value(3));
    }

    @Test
    void consumeBeyondQuantityIs409() throws Exception {
        when(service.consume("i1", 9)).thenThrow(new InsufficientStockException("i1", 5, 9));
        mvc.perform(patch("/api/stocks/items/i1/consume").with(as("hospital"))
                        .contentType(MediaType.APPLICATION_JSON).content("{\"quantity\":9}"))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.title").value("Insufficient stock"))
                .andExpect(jsonPath("$.available").value(5))
                .andExpect(jsonPath("$.requested").value(9));
    }

    @Test
    void consumeUnknownItemIs404AndZeroIs400() throws Exception {
        when(service.consume(eq("nope"), anyInt())).thenThrow(new StockItemNotFoundException("nope"));
        mvc.perform(patch("/api/stocks/items/nope/consume").with(as("hospital"))
                        .contentType(MediaType.APPLICATION_JSON).content(CONSUME))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.title").value("Stock item not found"));
        mvc.perform(patch("/api/stocks/items/i1/consume").with(as("hospital"))
                        .contentType(MediaType.APPLICATION_JSON).content("{\"quantity\":0}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.errors.quantity").exists());
    }

    @Test
    void keycloakRealmRolesAreMapped() throws Exception {
        when(service.recordDonation(any())).thenReturn(new DonationStockResponse(2L, BloodGroup.O_NEG, 1, false));
        mvc.perform(post("/api/stocks/blood/donations").with(jwt()
                                .jwt(j -> j.claim("realm_access", Map.of("roles", List.of("hospital"))))
                                .authorities(SecurityConfig::realmRoles))
                        .contentType(MediaType.APPLICATION_JSON).content(DONATION))
                .andExpect(status().isCreated());
        mvc.perform(post("/api/stocks/blood/donations").with(jwt()
                                .jwt(j -> j.claim("realm_access", Map.of("roles", List.of("donor"))))
                                .authorities(SecurityConfig::realmRoles))
                        .contentType(MediaType.APPLICATION_JSON).content(DONATION))
                .andExpect(status().isForbidden());
    }

    private static RequestPostProcessor as(String role) {
        return jwt().jwt(j -> j.subject("kc-" + role))
                .authorities(new SimpleGrantedAuthority("ROLE_" + role.toUpperCase()));
    }

    private static StockItemResponse item(String id, BloodGroup group, int quantity, boolean surplus) {
        return new StockItemResponse(id, 2L, "Hôpital Charles Nicolle", StockType.BLOOD, group, null,
                quantity, "units", surplus, null, Instant.now());
    }
}
