package com.medilink.appointment.repository;

import com.medilink.appointment.model.Appointment;
import com.medilink.appointment.model.AppointmentStatus;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.LocalDateTime;
import java.util.List;

public interface AppointmentRepository extends JpaRepository<Appointment, Long> {

    boolean existsByDonorIdAndRequestIdAndStatus(Long donorId, String requestId, AppointmentStatus status);

    long countBySiteIdAndSlotStartAndStatus(Long siteId, LocalDateTime slotStart, AppointmentStatus status);

    /** Newest first: latest slot first, then latest created. */
    List<Appointment> findByDonorIdOrderBySlotStartDescIdDesc(Long donorId);

    List<Appointment> findBySiteIdOrderBySlotStartAscIdAsc(Long siteId);

    /** Appointments of a site whose slot starts in [from, to). */
    @Query("""
            select a from Appointment a
            where a.siteId = :siteId and a.slotStart >= :from and a.slotStart < :to
            order by a.slotStart asc, a.id asc
            """)
    List<Appointment> findBySiteBetween(@Param("siteId") Long siteId,
                                        @Param("from") LocalDateTime from,
                                        @Param("to") LocalDateTime to);
}
