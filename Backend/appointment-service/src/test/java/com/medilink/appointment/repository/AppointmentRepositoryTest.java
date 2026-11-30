package com.medilink.appointment.repository;

import com.medilink.appointment.model.Appointment;
import com.medilink.appointment.model.AppointmentStatus;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.orm.jpa.DataJpaTest;
import org.springframework.test.context.ActiveProfiles;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;

/** Runs on H2 in MySQL mode (application-test.yml). */
@DataJpaTest
@ActiveProfiles("test")
class AppointmentRepositoryTest {

    private static final LocalDate DAY = LocalDate.of(2026, 11, 24);

    @Autowired
    AppointmentRepository repository;

    @BeforeEach
    void setUp() {
        repository.deleteAll();
        repository.saveAll(List.of(
                appt(5L, "r1", 2L, DAY.atTime(9, 0), AppointmentStatus.BOOKED),
                appt(6L, "r1", 2L, DAY.atTime(9, 0), AppointmentStatus.BOOKED),
                appt(7L, "r1", 2L, DAY.atTime(9, 0), AppointmentStatus.CANCELLED),
                appt(5L, "r2", 2L, DAY.atTime(11, 30), AppointmentStatus.COMPLETED),
                appt(5L, "r3", 3L, DAY.plusDays(1).atTime(8, 0), AppointmentStatus.BOOKED),
                appt(8L, "r1", 2L, DAY.plusDays(1).atTime(8, 0), AppointmentStatus.BOOKED)));
    }

    @Test
    void detectsBookedDuplicateOnly() {
        assertThat(repository.existsByDonorIdAndRequestIdAndStatus(5L, "r1", AppointmentStatus.BOOKED)).isTrue();
        assertThat(repository.existsByDonorIdAndRequestIdAndStatus(7L, "r1", AppointmentStatus.BOOKED)).isFalse();
        assertThat(repository.existsByDonorIdAndRequestIdAndStatus(5L, "r2", AppointmentStatus.BOOKED)).isFalse();
    }

    @Test
    void countsBookedPerSiteAndSlot() {
        assertThat(repository.countBySiteIdAndSlotStartAndStatus(2L, DAY.atTime(9, 0), AppointmentStatus.BOOKED))
                .isEqualTo(2);
        assertThat(repository.countBySiteIdAndSlotStartAndStatus(3L, DAY.atTime(9, 0), AppointmentStatus.BOOKED))
                .isZero();
    }

    @Test
    void findsOneDayOfASite() {
        List<Appointment> day = repository.findBySiteBetween(2L, DAY.atStartOfDay(), DAY.plusDays(1).atStartOfDay());
        assertThat(day).hasSize(4).extracting(Appointment::getSlotStart)
                .containsExactly(DAY.atTime(9, 0), DAY.atTime(9, 0), DAY.atTime(9, 0), DAY.atTime(11, 30));
        assertThat(repository.findBySiteIdOrderBySlotStartAscIdAsc(2L)).hasSize(5);
    }

    @Test
    void donorAppointmentsNewestFirst() {
        assertThat(repository.findByDonorIdOrderBySlotStartDescIdDesc(5L)).extracting(Appointment::getRequestId)
                .containsExactly("r3", "r2", "r1");
    }

    @Test
    void timestampsAndDefaultsAreSet() {
        Appointment saved = repository.save(Appointment.builder().donorId(9L).requestId("r9").siteId(2L)
                .slotStart(DAY.atTime(15, 30)).slotEnd(DAY.atTime(16, 0)).build());
        assertThat(saved.getId()).isNotNull();
        assertThat(saved.getStatus()).isEqualTo(AppointmentStatus.BOOKED);
        assertThat(saved.getCreatedAt()).isNotNull();
    }

    private static Appointment appt(Long donor, String req, Long site, LocalDateTime start, AppointmentStatus st) {
        return Appointment.builder().donorId(donor).requestId(req).siteId(site)
                .slotStart(start).slotEnd(start.plusMinutes(30)).status(st).build();
    }
}
