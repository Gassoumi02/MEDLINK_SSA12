package com.medilink.user.repository;

import com.medilink.user.model.BloodGroup;
import com.medilink.user.model.Role;
import com.medilink.user.model.User;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.orm.jpa.DataJpaTest;
import org.springframework.test.context.ActiveProfiles;

import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;

@DataJpaTest
@ActiveProfiles("test")
class UserRepositoryTest {

    @Autowired
    UserRepository repository;

    @BeforeEach
    void setUp() {
        repository.saveAll(List.of(
                donor("a@x.tn", BloodGroup.O_NEG, true),
                donor("b@x.tn", BloodGroup.O_NEG, false),   // inactive
                donor("c@x.tn", BloodGroup.A_POS, true),
                User.builder().firstName("H").lastName("H").email("h@x.tn").role(Role.HOSPITAL)
                        .siteName("Hosp").latitude(36.8).longitude(10.1).build()
        ));
    }

    @Test
    void findsOnlyActiveDonorsOfRequestedGroups() {
        List<User> found = repository.findByRoleAndBloodGroupInAndActiveTrue(Role.DONOR, List.of(BloodGroup.O_NEG));
        assertThat(found).extracting(User::getEmail).containsExactly("a@x.tn");

        List<User> several = repository.findByRoleAndBloodGroupInAndActiveTrue(Role.DONOR,
                List.of(BloodGroup.O_NEG, BloodGroup.A_POS));
        assertThat(several).extracting(User::getEmail).containsExactlyInAnyOrder("a@x.tn", "c@x.tn");
    }

    @Test
    void emailLookupIgnoresCase() {
        assertThat(repository.existsByEmailIgnoreCase("A@X.TN")).isTrue();
        assertThat(repository.existsByEmailIgnoreCase("nobody@x.tn")).isFalse();
    }

    @Test
    void timestampsAreSet() {
        User saved = repository.findByEmailIgnoreCase("a@x.tn").orElseThrow();
        assertThat(saved.getCreatedAt()).isNotNull();
        assertThat(saved.isActive()).isTrue();
    }

    private static User donor(String email, BloodGroup group, boolean active) {
        return User.builder().firstName("D").lastName("D").email(email).role(Role.DONOR)
                .bloodGroup(group).latitude(36.8).longitude(10.18).active(active).build();
    }
}
