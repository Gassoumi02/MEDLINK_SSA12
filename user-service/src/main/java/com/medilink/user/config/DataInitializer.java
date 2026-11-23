package com.medilink.user.config;

import com.medilink.user.model.BloodGroup;
import com.medilink.user.model.Role;
import com.medilink.user.model.User;
import com.medilink.user.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

import static com.medilink.user.model.BloodGroup.*;

/**
 * Demo data for the MediLink scenario (urgent O- need in Tunis).
 * Runs only when the users table is empty.
 * keycloakId values are the usernames of the test users in keycloak/medilink-realm.json
 * and must be replaced by the real Keycloak ids (sub) once the realm is final.
 */
@Slf4j
@Component
@RequiredArgsConstructor
@ConditionalOnProperty(name = "medilink.demo-data.enabled", havingValue = "true", matchIfMissing = true)
public class DataInitializer implements ApplicationRunner {

    private final UserRepository repository;

    @Override
    @Transactional
    public void run(ApplicationArguments args) {
        if (repository.count() > 0) {
            log.info("Users already present, demo data skipped");
            return;
        }
        List<User> users = List.of(
                site("admin", "Admin", "MediLink", "admin@medilink.tn", Role.ADMIN, null, null, null, "Tunis"),
                site("hospital", "Service", "Hématologie", "contact@charlesnicolle.tn", Role.HOSPITAL,
                        "Hôpital Charles Nicolle", 36.8024, 10.1625, "Tunis"),
                site(null, "Service", "Urgences", "contact@abderrahmen-mami.tn", Role.HOSPITAL,
                        "Hôpital Abderrahmen Mami", 36.8625, 10.1956, "Ariana"),
                site("pharmacy", "Pharmacie", "Centrale", "contact@pharmacie-centrale.tn", Role.PHARMACY,
                        "Pharmacie Centrale de Tunisie", 36.8190, 10.1658, "Tunis"),

                donor("donor", "Amira", "Trabelsi", "amira.trabelsi@example.com", O_NEG, 36.8065, 10.1815, "Tunis"),
                donor(null, "Youssef", "Ben Salah", "youssef.bensalah@example.com", O_NEG, 36.8530, 10.1950, "Ariana"),
                donor(null, "Sarra", "Mejri", "sarra.mejri@example.com", O_NEG, 36.7470, 10.2150, "Ben Arous"),
                donor(null, "Mehdi", "Khelifi", "mehdi.khelifi@example.com", O_POS, 36.8380, 10.2370, "La Marsa"),
                donor(null, "Ines", "Haddad", "ines.haddad@example.com", A_POS, 36.8100, 10.1400, "Bardo"),
                donor(null, "Karim", "Jaziri", "karim.jaziri@example.com", A_NEG, 36.8890, 10.3240, "Gammarth"),
                donor(null, "Nour", "Chaabane", "nour.chaabane@example.com", B_POS, 36.7800, 10.1800, "Tunis"),
                donor(null, "Hela", "Gharbi", "hela.gharbi@example.com", B_NEG, 36.8600, 10.1600, "Manouba"),
                donor(null, "Walid", "Sassi", "walid.sassi@example.com", AB_POS, 36.7330, 10.2830, "Rades"),
                donor(null, "Rim", "Ayari", "rim.ayari@example.com", AB_NEG, 36.4000, 10.6160, "Nabeul"),
                donor(null, "Sami", "Bouazizi", "sami.bouazizi@example.com", O_NEG, 35.8256, 10.6084, "Sousse")
        );
        repository.saveAll(users);
        log.info("Demo data loaded: {} users", users.size());
    }

    private static User donor(String keycloakId, String first, String last, String email,
                              BloodGroup group, double lat, double lng, String city) {
        return User.builder().keycloakId(keycloakId).firstName(first).lastName(last).email(email)
                .phone("+216 20 000 000").role(Role.DONOR).bloodGroup(group)
                .latitude(lat).longitude(lng).city(city).build();
    }

    private static User site(String keycloakId, String first, String last, String email, Role role,
                             String siteName, Double lat, Double lng, String city) {
        return User.builder().keycloakId(keycloakId).firstName(first).lastName(last).email(email)
                .phone("+216 71 000 000").role(role).siteName(siteName)
                .latitude(lat).longitude(lng).city(city).build();
    }
}
