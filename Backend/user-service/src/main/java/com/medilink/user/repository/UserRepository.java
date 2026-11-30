package com.medilink.user.repository;

import com.medilink.user.model.BloodGroup;
import com.medilink.user.model.Role;
import com.medilink.user.model.User;
import com.medilink.user.model.UserStatus;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Collection;
import java.util.List;
import java.util.Optional;

public interface UserRepository extends JpaRepository<User, Long> {

    boolean existsByEmailIgnoreCase(String email);

    boolean existsByKeycloakId(String keycloakId);

    Optional<User> findByEmailIgnoreCase(String email);

    Optional<User> findByKeycloakId(String keycloakId);

    List<User> findByActiveTrue();

    List<User> findByRoleAndActiveTrue(Role role);

    List<User> findByRoleAndBloodGroupInAndActiveTrue(Role role, Collection<BloodGroup> bloodGroups);

    /** Admin verification queue, oldest first. */
    List<User> findByStatusAndActiveTrueOrderByCreatedAtAscIdAsc(UserStatus status);
}
