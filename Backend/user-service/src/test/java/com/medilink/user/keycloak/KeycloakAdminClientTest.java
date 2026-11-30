package com.medilink.user.keycloak;

import com.github.tomakehurst.wiremock.WireMockServer;
import com.medilink.user.exception.KeycloakUnavailableException;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import java.time.Duration;

import static com.github.tomakehurst.wiremock.client.WireMock.*;
import static com.github.tomakehurst.wiremock.core.WireMockConfiguration.options;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

/** The real client against a fake Keycloak Admin REST API. */
class KeycloakAdminClientTest {

    WireMockServer kc;
    KeycloakAdminClient client;

    @BeforeEach
    void setUp() {
        kc = new WireMockServer(options().dynamicPort());
        kc.start();
        String base = "http://localhost:" + kc.port();
        client = new KeycloakAdminClient(new KeycloakAdminProperties(true, base, "medilink",
                base + "/realms/medilink/protocol/openid-connect/token", "user-service", "secret", Duration.ofSeconds(2)));
        kc.stubFor(post("/realms/medilink/protocol/openid-connect/token")
                .willReturn(okJson("{\"access_token\":\"admin-token\",\"expires_in\":300}")));
        kc.stubFor(get("/admin/realms/medilink/roles/hospital")
                .willReturn(okJson("{\"id\":\"r-1\",\"name\":\"hospital\"}")));
        kc.stubFor(get("/admin/realms/medilink/roles/donor")
                .willReturn(okJson("{\"id\":\"r-2\",\"name\":\"donor\"}")));
        kc.stubFor(post("/admin/realms/medilink/users/u-1/role-mappings/realm").willReturn(noContent()));
        kc.stubFor(delete("/admin/realms/medilink/users/u-1/role-mappings/realm").willReturn(noContent()));
    }

    @AfterEach
    void tearDown() {
        kc.stop();
    }

    @Test
    void addsARealmRoleWithAClientCredentialsToken() {
        client.addRealmRole("u-1", "hospital");

        kc.verify(postRequestedFor(urlEqualTo("/realms/medilink/protocol/openid-connect/token"))
                .withRequestBody(containing("grant_type=client_credentials"))
                .withRequestBody(containing("client_id=user-service")));
        kc.verify(postRequestedFor(urlEqualTo("/admin/realms/medilink/users/u-1/role-mappings/realm"))
                .withHeader("Authorization", equalTo("Bearer admin-token"))
                .withRequestBody(equalToJson("[{\"id\":\"r-1\",\"name\":\"hospital\"}]")));
    }

    @Test
    void removesARealmRoleAndReusesTheCachedToken() {
        client.removeRealmRole("u-1", "donor");
        client.addRealmRole("u-1", "hospital");

        kc.verify(deleteRequestedFor(urlEqualTo("/admin/realms/medilink/users/u-1/role-mappings/realm"))
                .withRequestBody(equalToJson("[{\"id\":\"r-2\",\"name\":\"donor\"}]")));
        kc.verify(1, postRequestedFor(urlEqualTo("/realms/medilink/protocol/openid-connect/token")));
    }

    @Test
    void keycloakErrorsBecomeKeycloakUnavailable() {
        kc.stubFor(post("/admin/realms/medilink/users/u-1/role-mappings/realm").willReturn(serverError()));
        assertThatThrownBy(() -> client.addRealmRole("u-1", "hospital"))
                .isInstanceOf(KeycloakUnavailableException.class)
                .hasMessageContaining("add realm role hospital to user u-1");
    }

    @Test
    void keycloakDownBecomesKeycloakUnavailable() {
        kc.stop();
        assertThatThrownBy(() -> client.removeRealmRole("u-1", "donor"))
                .isInstanceOf(KeycloakUnavailableException.class);
    }

    @Test
    void disabledClientSendsNothing() {
        KeycloakAdminClient off = new KeycloakAdminClient(new KeycloakAdminProperties(false,
                "http://localhost:" + kc.port(), "medilink", "http://unused", "c", "s", null));
        off.addRealmRole("u-1", "hospital");
        kc.verify(0, anyRequestedFor(anyUrl()));
    }
}
