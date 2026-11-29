package com.medilink.user.controller;

import com.medilink.user.config.SecurityConfig;
import com.medilink.user.dto.UserResponse;
import com.medilink.user.exception.KeycloakUnavailableException;
import com.medilink.user.model.Role;
import com.medilink.user.model.UserStatus;
import com.medilink.user.security.AccessGuard;
import com.medilink.user.service.RegistrationService;
import org.junit.jupiter.api.Test;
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

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.jwt;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@WebMvcTest(RegistrationController.class)
@Import({SecurityConfig.class, AccessGuard.class})
class RegistrationControllerTest {

    @Autowired MockMvc mvc;
    @MockitoBean RegistrationService service;
    @MockitoBean JwtDecoder jwtDecoder;

    private static final String HOSPITAL_JSON = """
            {"firstName":"Service","lastName":"Urgences","email":"lac@x.tn","role":"HOSPITAL",
             "latitude":36.83,"longitude":10.23,"city":"Tunis","siteName":"Clinique du Lac",
             "licenseNumber":"MS-TN-2024-0173"}
            """;

    @Test
    void anySignedInAccountCanRegister() throws Exception {
        when(service.register(any())).thenReturn(site(9L, UserStatus.PENDING_VERIFICATION));
        mvc.perform(post("/api/users/registrations").with(as("donor"))
                        .contentType(MediaType.APPLICATION_JSON).content(HOSPITAL_JSON))
                .andExpect(status().isCreated())
                .andExpect(header().string("Location", "http://localhost/api/users/9"))
                .andExpect(jsonPath("$.status").value("PENDING_VERIFICATION"))
                .andExpect(jsonPath("$.licenseNumber").value("MS-TN-2024-0173"));
    }

    @Test
    void registrationNeedsAToken() throws Exception {
        mvc.perform(post("/api/users/registrations").contentType(MediaType.APPLICATION_JSON).content(HOSPITAL_JSON))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void verificationEndpointsAreAdminOnly() throws Exception {
        mvc.perform(get("/api/users/pending").with(as("hospital"))).andExpect(status().isForbidden());
        mvc.perform(post("/api/users/9/approve").with(as("donor"))).andExpect(status().isForbidden());
        mvc.perform(post("/api/users/9/reject").with(as("pharmacy"))
                        .contentType(MediaType.APPLICATION_JSON).content("{\"reason\":\"nope\"}"))
                .andExpect(status().isForbidden());
        verifyNoInteractions(service);
    }

    @Test
    void adminSeesTheQueueAndApproves() throws Exception {
        when(service.pending()).thenReturn(List.of(site(9L, UserStatus.PENDING_VERIFICATION)));
        when(service.approve(9L)).thenReturn(site(9L, UserStatus.ACTIVE));

        mvc.perform(get("/api/users/pending").with(as("admin")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].siteName").value("Clinique du Lac"));
        mvc.perform(post("/api/users/9/approve").with(as("admin")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("ACTIVE"));
    }

    @Test
    void rejectNeedsAReason() throws Exception {
        mvc.perform(post("/api/users/9/reject").with(as("admin"))
                        .contentType(MediaType.APPLICATION_JSON).content("{\"reason\":\"\"}"))
                .andExpect(status().isBadRequest());
        when(service.reject(eq(9L), any())).thenReturn(site(9L, UserStatus.REJECTED));
        mvc.perform(post("/api/users/9/reject").with(as("admin"))
                        .contentType(MediaType.APPLICATION_JSON).content("{\"reason\":\"Licence not in the register\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("REJECTED"));
    }

    @Test
    void keycloakDownOnApproveIs503() throws Exception {
        when(service.approve(9L)).thenThrow(new KeycloakUnavailableException("Keycloak could not add realm role", null));
        mvc.perform(post("/api/users/9/approve").with(as("admin")))
                .andExpect(status().isServiceUnavailable())
                .andExpect(jsonPath("$.title").value("Keycloak unavailable"));
    }

    private static RequestPostProcessor as(String role) {
        return jwt().jwt(j -> j.subject("kc-" + role))
                .authorities(new SimpleGrantedAuthority("ROLE_" + role.toUpperCase()));
    }

    private static UserResponse site(Long id, UserStatus status) {
        return new UserResponse(id, "kc-site", "Service", "Urgences", "lac@x.tn", null, Role.HOSPITAL, null,
                36.83, 10.23, null, "Tunis", "Clinique du Lac", true, status, "MS-TN-2024-0173", null, null, null,
                false, Instant.now(), Instant.now());
    }
}
