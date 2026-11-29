package com.medilink.user.model;

import jakarta.persistence.*;
import lombok.*;
import org.hibernate.annotations.CreationTimestamp;
import org.hibernate.annotations.UpdateTimestamp;

import java.time.Instant;

@Entity
@Table(name = "users", indexes = {
        @Index(name = "idx_users_role", columnList = "role"),
        @Index(name = "idx_users_blood_group", columnList = "bloodGroup")
})
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class User {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    /** Keycloak subject ("sub" claim) of this user, when linked. */
    @Column(unique = true)
    private String keycloakId;

    @Column(nullable = false)
    private String firstName;

    @Column(nullable = false)
    private String lastName;

    @Column(nullable = false, unique = true)
    private String email;

    private String phone;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private Role role;

    /** Required for donors, null for other roles. */
    @Enumerated(EnumType.STRING)
    @Column(length = 10)
    private BloodGroup bloodGroup;

    private Double latitude;

    private Double longitude;

    private String address;

    private String city;

    /** Name of the hospital or pharmacy (sites only). */
    private String siteName;

    @Builder.Default
    @Column(nullable = false)
    private boolean active = true;

    /**
     * Verification state. The DB default fills existing rows with ACTIVE when ddl-auto=update adds the column.
     */
    @Builder.Default
    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 30, columnDefinition = "varchar(30) default 'ACTIVE'")
    private UserStatus status = UserStatus.ACTIVE;

    /** Official registration / licence number of a hospital or pharmacy. */
    @Column(length = 50)
    private String licenseNumber;

    /** Why an admin rejected this site (REJECTED only). */
    @Column(length = 300)
    private String rejectionReason;

    /** When an admin approved this site. */
    private Instant verifiedAt;

    /** Admin (username, or Keycloak sub) who approved this site. */
    @Column(length = 100)
    private String verifiedBy;

    /**
     * True when a Keycloak role change for this user could not be applied (Keycloak down at registration).
     * The admin approve re-applies every role change and clears it.
     */
    @Builder.Default
    @Column(nullable = false, columnDefinition = "boolean default false")
    private boolean keycloakSyncPending = false;

    @CreationTimestamp
    @Column(updatable = false)
    private Instant createdAt;

    @UpdateTimestamp
    private Instant updatedAt;

    @PrePersist
    void defaultStatus() {
        if (status == null) {
            status = UserStatus.ACTIVE;
        }
    }

    public boolean isVerified() {
        return status == UserStatus.ACTIVE;
    }
}
