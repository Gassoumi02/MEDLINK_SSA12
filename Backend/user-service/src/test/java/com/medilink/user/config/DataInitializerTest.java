package com.medilink.user.config;

import com.medilink.user.model.BloodGroup;
import com.medilink.user.model.Role;
import com.medilink.user.repository.UserRepository;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.orm.jpa.DataJpaTest;
import org.springframework.test.context.ActiveProfiles;

import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;

@DataJpaTest
@ActiveProfiles("test")
class DataInitializerTest {

    @Autowired
    UserRepository repository;

    @Test
    void loadsDemoDataOnceAndIncludesONegDonors() {
        DataInitializer initializer = new DataInitializer(repository);
        initializer.run(null);
        long count = repository.count();
        initializer.run(null); // second run must not duplicate

        assertThat(repository.count()).isEqualTo(count).isGreaterThan(10);
        assertThat(repository.findByRoleAndBloodGroupInAndActiveTrue(Role.DONOR, List.of(BloodGroup.O_NEG)))
                .hasSizeGreaterThanOrEqualTo(3);
        assertThat(repository.findByRoleAndActiveTrue(Role.HOSPITAL)).hasSize(2);
    }
}
