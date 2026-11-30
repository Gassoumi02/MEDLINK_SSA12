package com.medilink.user.controller;

import com.medilink.user.config.SecurityConfig;
import com.medilink.user.dto.DonorResponse;
import com.medilink.user.dto.SiteCheckResponse;
import com.medilink.user.dto.UserResponse;
import com.medilink.user.exception.DuplicateEmailException;
import com.medilink.user.exception.UserNotFoundException;
import com.medilink.user.model.BloodGroup;
import com.medilink.user.model.Role;
import com.medilink.user.security.AccessGuard;
import com.medilink.user.service.UserService;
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

@WebMvcTest(UserController.class)
@Import({SecurityConfig.class, AccessGuard.class})
class UserControllerTest {

    private static final String DONOR_JSON = """
            {"firstName":"Amira","lastName":"Trabelsi","email":"amira@x.tn","role":"DONOR",
             "bloodGroup":"O-","latitude":36.8065,"longitude":10.1815,"city":"Tunis"}
            """;

    @Autowired
    MockMvc mvc;

    @MockitoBean
    UserService service;

    @MockitoBean
    JwtDecoder jwtDecoder;

    @Test
    void requestWithoutTokenIsRejected() throws Exception {
        mvc.perform(get("/api/users/1")).andExpect(status().isUnauthorized());
    }

    @Test
    void swaggerIsPublic() throws Exception {
        // Docs may not be served in a @WebMvcTest slice, but security must not block them.
        mvc.perform(get("/v3/api-docs")).andExpect(r ->
                org.assertj.core.api.Assertions.assertThat(r.getResponse().getStatus()).isNotEqualTo(401));
    }

    @Test
    void getById() throws Exception {
        when(service.getById(1L)).thenReturn(response(1L));
        mvc.perform(get("/api/users/1").with(as("donor")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.email").value("amira@x.tn"))
                .andExpect(jsonPath("$.bloodGroup").value("O-"));
    }

    @Test
    void unknownUserIs404() throws Exception {
        when(service.getById(9L)).thenThrow(UserNotFoundException.byId(9L));
        mvc.perform(get("/api/users/9").with(as("donor")))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.title").value("User not found"));
    }

    @Test
    void createReturns201WithLocation() throws Exception {
        when(service.create(any())).thenReturn(response(7L));
        mvc.perform(post("/api/users").with(as("donor"))
                        .contentType(MediaType.APPLICATION_JSON).content(DONOR_JSON))
                .andExpect(status().isCreated())
                .andExpect(header().string("Location", "http://localhost/api/users/7"))
                .andExpect(jsonPath("$.id").value(7));
    }

    @Test
    void invalidBodyIs400WithFieldErrors() throws Exception {
        mvc.perform(post("/api/users").with(as("donor"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"firstName\":\"\",\"email\":\"not-an-email\",\"role\":\"DONOR\"}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.errors.email").exists())
                .andExpect(jsonPath("$.errors.firstName").exists());
        verifyNoInteractions(service);
    }

    @Test
    void unknownBloodGroupIs400() throws Exception {
        mvc.perform(post("/api/users").with(as("donor"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(DONOR_JSON.replace("\"O-\"", "\"Z+\"")))
                .andExpect(status().isBadRequest());
    }

    @Test
    void duplicateEmailIs409() throws Exception {
        when(service.create(any())).thenThrow(new DuplicateEmailException("amira@x.tn"));
        mvc.perform(post("/api/users").with(as("donor"))
                        .contentType(MediaType.APPLICATION_JSON).content(DONOR_JSON))
                .andExpect(status().isConflict());
    }

    @Test
    void donorsEndpointParsesBloodGroups() throws Exception {
        when(service.findDonors(List.of(BloodGroup.O_NEG, BloodGroup.O_POS))).thenReturn(List.of(
                new DonorResponse(1L, "Amira", "Trabelsi", BloodGroup.O_NEG, 36.8, 10.18, "Tunis")));
        mvc.perform(get("/api/users/donors").param("bloodGroups", "O-,O+").with(as("hospital")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].bloodGroup").value("O-"))
                .andExpect(jsonPath("$[0].latitude").value(36.8));
    }

    @Test
    void siteExists() throws Exception {
        when(service.checkSite(2L)).thenReturn(
                new SiteCheckResponse(2L, true, Role.HOSPITAL, "Charles Nicolle", 36.8, 10.16));
        mvc.perform(get("/api/users/sites/2/exists").with(as("hospital")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.exists").value(true))
                .andExpect(jsonPath("$.role").value("HOSPITAL"));
    }

    @Test
    void deleteRequiresAdmin() throws Exception {
        mvc.perform(delete("/api/users/1").with(as("donor"))).andExpect(status().isForbidden());
        verify(service, never()).deactivate(any());

        mvc.perform(delete("/api/users/1").with(as("admin"))).andExpect(status().isNoContent());
        verify(service).deactivate(1L);
    }

    @Test
    void listRequiresAdmin() throws Exception {
        mvc.perform(get("/api/users").with(as("hospital"))).andExpect(status().isForbidden());
        when(service.list(Role.DONOR)).thenReturn(List.of(response(1L)));
        mvc.perform(get("/api/users").param("role", "DONOR").with(as("admin")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].id").value(1));
    }

    @Test
    void meUsesTokenSubject() throws Exception {
        when(service.getByKeycloakId("kc-42")).thenReturn(response(42L));
        mvc.perform(get("/api/users/me").with(jwt().jwt(j -> j.subject("kc-42"))
                        .authorities(new SimpleGrantedAuthority("ROLE_DONOR"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(42));
        verify(service).getByKeycloakId(eq("kc-42"));
    }

    @Test
    void keycloakRealmRolesAreMapped() throws Exception {
        // Real converter: realm_access.roles = ["admin"] must give ROLE_ADMIN.
        mvc.perform(delete("/api/users/3").with(jwt()
                        .jwt(j -> j.claim("realm_access", java.util.Map.of("roles", List.of("admin"))))
                        .authorities(SecurityConfig::realmRoles)))
                .andExpect(status().isNoContent());
    }

    private static RequestPostProcessor as(String role) {
        return jwt().jwt(j -> j.subject("kc-" + role))
                .authorities(new SimpleGrantedAuthority("ROLE_" + role.toUpperCase()));
    }

    private static UserResponse response(Long id) {
        return new UserResponse(id, null, "Amira", "Trabelsi", "amira@x.tn", null, Role.DONOR,
                BloodGroup.O_NEG, 36.8065, 10.1815, null, "Tunis", null, true, Instant.now(), Instant.now());
    }
}
