package com.medilink.donation.security;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import com.fasterxml.jackson.annotation.JsonProperty;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.MediaType;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.stereotype.Component;
import org.springframework.util.LinkedMultiValueMap;
import org.springframework.util.MultiValueMap;
import org.springframework.web.client.RestClient;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.Optional;

/**
 * Gets (and caches until shortly before expiry) an access token for the donation-service Keycloak client
 * with the client_credentials grant. Never throws: if the login is disabled or Keycloak fails, it returns
 * empty and the call goes out without Authorization (Stock then answers 401 and the donation stays pending).
 */
@Slf4j
@Component
public class ServiceTokenProvider {

    private static final Duration EXPIRY_MARGIN = Duration.ofSeconds(30);

    private final ServiceAuthProperties properties;
    private final Clock clock;
    private final RestClient restClient;

    private String cachedToken;
    private Instant cachedUntil = Instant.MIN;

    public ServiceTokenProvider(ServiceAuthProperties properties, Clock clock, RestClient.Builder builder) {
        this.properties = properties;
        this.clock = clock;
        SimpleClientHttpRequestFactory factory = new SimpleClientHttpRequestFactory();
        factory.setConnectTimeout(Duration.ofSeconds(2));
        factory.setReadTimeout(Duration.ofSeconds(3));
        this.restClient = builder.clone().requestFactory(factory).build();
        if (properties.usable()) {
            log.info("Service login enabled: client '{}' at {}", properties.clientId(), properties.tokenUri());
        } else {
            log.info("Service login disabled: background calls to other services carry no token "
                    + "(set medilink.service-auth.enabled=true and medilink.service-auth.client-secret)");
        }
    }

    public boolean isEnabled() {
        return properties.usable();
    }

    public synchronized Optional<String> token() {
        if (!properties.usable()) {
            return Optional.empty();
        }
        Instant now = clock.instant();
        if (cachedToken != null && now.isBefore(cachedUntil)) {
            return Optional.of(cachedToken);
        }
        try {
            MultiValueMap<String, String> form = new LinkedMultiValueMap<>();
            form.add("grant_type", "client_credentials");
            form.add("client_id", properties.clientId());
            form.add("client_secret", properties.clientSecret());
            TokenResponse response = restClient.post()
                    .uri(properties.tokenUri())
                    .contentType(MediaType.APPLICATION_FORM_URLENCODED)
                    .body(form)
                    .retrieve()
                    .body(TokenResponse.class);
            if (response == null || response.accessToken() == null) {
                log.warn("Keycloak returned no access token for client '{}'", properties.clientId());
                return Optional.empty();
            }
            long expiresIn = response.expiresIn() == null ? 60 : response.expiresIn();
            cachedToken = response.accessToken();
            cachedUntil = now.plusSeconds(expiresIn).minus(EXPIRY_MARGIN);
            return Optional.of(cachedToken);
        } catch (RuntimeException e) {
            log.warn("Service login failed for client '{}': {}", properties.clientId(), e.getMessage());
            return Optional.empty();
        }
    }

    @JsonIgnoreProperties(ignoreUnknown = true)
    record TokenResponse(@JsonProperty("access_token") String accessToken,
                         @JsonProperty("expires_in") Long expiresIn) {
    }
}
