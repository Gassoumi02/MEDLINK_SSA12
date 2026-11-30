package com.medilink.appointment.model;

import jakarta.persistence.*;
import lombok.*;
import org.hibernate.annotations.CreationTimestamp;
import org.hibernate.annotations.UpdateTimestamp;

import java.time.Instant;
import java.time.LocalDateTime;

@Entity
@Table(name = "appointments", indexes = {
        @Index(name = "idx_appointments_site_slot", columnList = "siteId, slotStart"),
        @Index(name = "idx_appointments_donor", columnList = "donorId"),
        @Index(name = "idx_appointments_request", columnList = "requestId")
})
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class Appointment {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false)
    private Long donorId;

    /** Id of the blood request (Request service, MongoDB id). */
    @Column(nullable = false, length = 64)
    private String requestId;

    /** Hospital or pharmacy where the donation takes place (User service id). */
    @Column(nullable = false)
    private Long siteId;

    /** Wall-clock start of the 30-minute slot (zone medilink.appointments.time-zone). */
    @Column(nullable = false)
    private LocalDateTime slotStart;

    /** slotStart + 30 minutes. */
    @Column(nullable = false)
    private LocalDateTime slotEnd;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    @Builder.Default
    private AppointmentStatus status = AppointmentStatus.BOOKED;

    @Column(length = 500)
    private String notes;

    @CreationTimestamp
    @Column(updatable = false)
    private Instant createdAt;

    @UpdateTimestamp
    private Instant updatedAt;
}
