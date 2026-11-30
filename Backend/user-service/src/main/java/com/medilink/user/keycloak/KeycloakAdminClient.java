package com.medilink.user.keycloak;

import com.medilink.user.exception.KeycloakUnavailableException;
import lombok.extern.slf4j.Slf4j;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.core.ParameterizedTypeReference;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.client.JdkClientHttpRequestFactory;
import org.springframework.stereotype.Component;
import org.springframework.util.LinkedMultiValueMap;
import org.springframework.util.MultiValueMap;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;
import org.springframework.web.client.RestClientResponseException;

import java.net.http.HttpClient;
import java.time.Instant;
import java.util.List;
import java.util.Map;

/**
 * Changes realm roles of Keycloak users through the Admin REST API, authenticated with a
 * client-credentials token that is cached until 30 s before it expires.
 * <p>
 * Every failure (connection refused, timeout, 5xx, 401/403, unknown user or role) becomes a
 * {@link KeycloakUnavailableException}. Adding a role mapping that is already there, or removing one that
 * is not, is a no-op in Keycloak, so every call can safely be retried.
 * <p>
 * When {@code medilink.keycloak.admin.enabled=false} (dev profile) nothing is sent: changes are only logged.
 */
@Slf4j
@Component
@EnableConfigurationProperties(KeycloakAdminProperties.class)
public class KeycloakAdminClient {

    /** A cached token is dropped this many seconds before it expires. */
    static final long EXPIRY_MARGIN_SECONDS = 30;

    private final KeycloakAdminProperties properties;
    private final RestClient restClient;

    private String cachedToken;
    private Instant cachedTokenValidUntil = Instant.MIN;

    public KeycloakAdminClient(KeycloakAdminProperties properties) {
        this.properties = properties;
        HttpClient httpClient = HttpClient.newBuilder().connectTimeout(properties.timeout()).build();
        JdkClientHttpRequestFactory factory = new JdkClientHttpRequestFactory(httpClient);
        factory.setReadTimeout(properties.timeout());
        this.restClient = RestClient.builder().requestFactory(factory).build();
    }

    public boolean isEnabled() {
        return properties.enabled();
    }

    /** Adds the realm role {@code roleName} to the user {@code userId} (Keycloak id = token sub). */
    public void addRealmRole(String userId, String roleName) {
        changeRealmRole(true, userId, roleName);
    }

    /** Removes the realm role {@code roleName} from the user {@code userId} (Keycloak id = token sub). */
    public void removeRealmRole(String userId, String roleName) {
        changeRealmRole(false, userId, roleName);
    }

    private void changeRealmRole(boolean add, String userId, String roleName) {
        String action = (add ? "add realm role " : "remove realm role ") + roleName
                + (add ? " to user " : " from user ") + userId;
        if (!properties.enabled()) {
            log.info("Keycloak admin disabled, skipped: {}", action);
            return;
        }
        try {
            String token = token();
            Map<String, Object> role = restClient.get()
                    .uri(properties.baseUrl() + "/admin/realms/{realm}/roles/{name}", properties.realm(), roleName)
                    .headers(h -> h.setBearerAuth(token))
                    .retrieve()
                    .body(new ParameterizedTypeReference<>() {
                    });
            restClient.method(add ? HttpMethod.POST : HttpMethod.DELETE)
                    .uri(properties.baseUrl() + "/admin/realms/{realm}/users/{id}/role-mappings/realm",
                            properties.realm(), userId)
                    .headers(h -> h.setBearerAuth(token))
                    .contentType(MediaType.APPLICATION_JSON)
                    .body(List.of(role))
                    .retrieve()
                    .toBodilessEntity();
            log.info("Keycloak: {}", action);
        } catch (RestClientException ex) {
            if (ex instanceof RestClientResponseException r && r.getStatusCode().isSameCodeAs(HttpStatus.UNAUTHORIZED)) {
                invalidateToken(); // revoked or rotated secret: get a fresh token next time
            }
            throw new KeycloakUnavailableException("Keycloak could not " + action + ": " + ex.getMessage(), ex);
        }
    }

    /** Client-credentials access token, reused until 30 s before it expires. */
    synchronized String token() {
        Instant now = Instant.now();
        if (cachedToken != null && now.isBefore(cachedTokenValidUntil)) {
            return cachedToken;
        }
        MultiValueMap<String, String> form = new LinkedMultiValueMap<>();
        form.add("grant_type", "client_credentials");
        form.add("client_id", properties.clientId());
        form.add("client_secret", properties.clientSecret());
        Map<String, Object> response = restClient.post()
                .uri(properties.tokenUri())
                .contentType(MediaType.APPLICATION_FORM_URLENCODED)
                .body(form)
                .retrieve()
                .body(new ParameterizedTypeReference<>() {
                });
        if (response == null || !(response.get("access_token") instanceof String accessToken)) {
            throw new RestClientException("No access_token in the token response");
        }
        long expiresIn = response.get("expires_in") instanceof Number n ? n.longValue() : 60;
        cachedToken = accessToken;
        cachedTokenValidUntil = now.plusSeconds(Math.max(0, expiresIn - EXPIRY_MARGIN_SECONDS));
        return accessToken;
    }

    /** Forgets the cached token (tests, or after a 401). */
    public synchronized void invalidateToken() {
        cachedToken = null;
        cachedTokenValidUntil = Instant.MIN;
    }
}
