package com.medilink.donation.security;

import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.boot.context.properties.bind.DefaultValue;

/**
 * medilink.service-auth.*: Keycloak client-credentials login used when there is no caller token to relay
 * (the scheduled stock retry job). Needs a confidential Keycloak client with a service account
 * (see README, "Service account").
 *
 * @param enabled      turn the service login on
 * @param tokenUri     Keycloak token endpoint
 * @param clientId     Keycloak client id (donation-service)
 * @param clientSecret Keycloak client secret
 */
@ConfigurationProperties(prefix = "medilink.service-auth")
public record ServiceAuthProperties(
        @DefaultValue("false") boolean enabled,
        @DefaultValue("http://localhost:8180/realms/medilink/protocol/openid-connect/token") String tokenUri,
        @DefaultValue("donation-service") String clientId,
        String clientSecret) {

    public boolean usable() {
        return enabled && notBlank(tokenUri) && notBlank(clientId) && notBlank(clientSecret);
    }

    private static boolean notBlank(String s) {
        return s != null && !s.isBlank();
    }
}
