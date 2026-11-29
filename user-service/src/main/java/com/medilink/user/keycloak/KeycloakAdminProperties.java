package com.medilink.user.keycloak;

import org.springframework.boot.context.properties.ConfigurationProperties;

import java.time.Duration;

/**
 * Keycloak Admin REST API access (medilink.keycloak.admin.*).
 * The confidential client {@code clientId} needs a service account with the realm-management roles
 * manage-users, view-users, query-users and view-realm.
 *
 * @param enabled      false (dev profile): role changes are only logged
 * @param baseUrl      Keycloak root, e.g. http://keycloak:8080
 * @param realm        realm whose users are changed
 * @param tokenUri     client-credentials token endpoint
 * @param clientId     confidential client id
 * @param clientSecret its secret
 * @param timeout      connect and read timeout of every call (3 s by default)
 */
@ConfigurationProperties("medilink.keycloak.admin")
public record KeycloakAdminProperties(
        boolean enabled,
        String baseUrl,
        String realm,
        String tokenUri,
        String clientId,
        String clientSecret,
        Duration timeout
) {
    public KeycloakAdminProperties {
        if (timeout == null) {
            timeout = Duration.ofSeconds(3);
        }
    }
}
