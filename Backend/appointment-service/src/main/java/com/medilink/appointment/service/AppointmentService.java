package com.medilink.appointment.service;

import com.medilink.appointment.client.MatchingClient;
import com.medilink.appointment.client.NotifiedResponse;
import com.medilink.appointment.dto.AppointmentRequest;
import com.medilink.appointment.dto.AppointmentResponse;
import com.medilink.appointment.dto.SlotResponse;
import com.medilink.appointment.exception.AppointmentNotFoundException;
import com.medilink.appointment.exception.BookingConflictException;
import com.medilink.appointment.exception.InvalidSlotException;
import com.medilink.appointment.exception.MatchingUnavailableException;
import com.medilink.appointment.mapper.AppointmentMapper;
import com.medilink.appointment.model.Appointment;
import com.medilink.appointment.model.AppointmentStatus;
import com.medilink.appointment.repository.AppointmentRepository;
import com.medilink.appointment.security.AccessGuard;
import com.medilink.appointment.security.OwnershipGuard;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.Duration;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

@Slf4j
@Service
public class AppointmentService {

    public static final Duration SLOT_LENGTH = Duration.ofMinutes(30);
    public static final LocalTime FIRST_SLOT = LocalTime.of(8, 0);
    /** Last start is 15:30, so the day ends at 16:00. */
    public static final LocalTime LAST_SLOT = LocalTime.of(15, 30);

    private final AppointmentRepository repository;
    private final MatchingClient matchingClient;
    private final AccessGuard accessGuard;
    private final OwnershipGuard ownershipGuard;
    private final Clock clock;
    private final int slotCapacity;

    public AppointmentService(AppointmentRepository repository, MatchingClient matchingClient,
                              AccessGuard accessGuard, OwnershipGuard ownershipGuard, Clock clock,
                              @Value("${medilink.appointments.slot-capacity:2}") int slotCapacity) {
        this.repository = repository;
        this.matchingClient = matchingClient;
        this.accessGuard = accessGuard;
        this.ownershipGuard = ownershipGuard;
        this.clock = clock;
        this.slotCapacity = slotCapacity;
    }

    /**
     * Books a slot. Order: ownership (a donor books only for himself: 403, 503 if User is down),
     * slot rules (400), duplicate (409), capacity (409), then Matching "notified" check
     * (409 if false, 503 if Matching is unreachable).
     */
    @Transactional
    public AppointmentResponse book(AppointmentRequest request) {
        ownershipGuard.checkOwnDonor(request.donorId());
        LocalDateTime start = request.slotStart();
        validateSlot(start);

        if (repository.existsByDonorIdAndRequestIdAndStatus(request.donorId(), request.requestId(),
                AppointmentStatus.BOOKED)) {
            throw BookingConflictException.duplicate(request.donorId(), request.requestId());
        }
        if (repository.countBySiteIdAndSlotStartAndStatus(request.siteId(), start, AppointmentStatus.BOOKED)
                >= slotCapacity) {
            throw BookingConflictException.slotFull(request.siteId(), start, slotCapacity);
        }

        NotifiedResponse notified = matchingClient.notified(request.requestId(), request.donorId());
        if (notified == null || notified.isUnavailable()) {
            throw new MatchingUnavailableException();
        }
        if (!notified.notified()) {
            throw BookingConflictException.notNotified(request.donorId(), request.requestId());
        }

        Appointment saved = repository.save(Appointment.builder()
                .donorId(request.donorId())
                .requestId(request.requestId())
                .siteId(request.siteId())
                .slotStart(start)
                .slotEnd(start.plus(SLOT_LENGTH))
                .status(AppointmentStatus.BOOKED)
                .notes(request.notes())
                .build());
        log.info("Appointment {} booked: donor {} request {} site {} at {} (by {})", saved.getId(),
                saved.getDonorId(), saved.getRequestId(), saved.getSiteId(), start, accessGuard.callerForLog());
        return AppointmentMapper.toResponse(saved);
    }

    /** Future, on a 30-minute boundary, start between 08:00 and 15:30. */
    void validateSlot(LocalDateTime start) {
        if (start.getSecond() != 0 || start.getNano() != 0 || start.getMinute() % 30 != 0) {
            throw new InvalidSlotException("Slot must start on a 30-minute boundary (e.g. 09:00 or 09:30): " + start);
        }
        LocalTime time = start.toLocalTime();
        if (time.isBefore(FIRST_SLOT) || time.isAfter(LAST_SLOT)) {
            throw new InvalidSlotException("Slot must start between 08:00 and 15:30 (opening hours 08:00-16:00): "
                    + start);
        }
        if (!start.isAfter(LocalDateTime.now(clock))) {
            throw new InvalidSlotException("Slot must be in the future: " + start);
        }
    }

    @Transactional(readOnly = true)
    public AppointmentResponse getById(Long id) {
        return AppointmentMapper.toResponse(find(id));
    }

    @Transactional(readOnly = true)
    public List<AppointmentResponse> byDonor(Long donorId) {
        ownershipGuard.checkOwnDonor(donorId);
        return repository.findByDonorIdOrderBySlotStartDescIdDesc(donorId).stream()
                .map(AppointmentMapper::toResponse).toList();
    }

    /** All appointments of a site (oldest slot first), or only those of one day. */
    @Transactional(readOnly = true)
    public List<AppointmentResponse> bySite(Long siteId, LocalDate date) {
        List<Appointment> list = date == null
                ? repository.findBySiteIdOrderBySlotStartAscIdAsc(siteId)
                : repository.findBySiteBetween(siteId, date.atStartOfDay(), date.plusDays(1).atStartOfDay());
        return list.stream().map(AppointmentMapper::toResponse).toList();
    }

    /**
     * The 16 slots of a day (08:00 to 16:00) with the places left. Past slots report 0 since they
     * can't be booked any more. date == null means today.
     */
    @Transactional(readOnly = true)
    public List<SlotResponse> slots(Long siteId, LocalDate date) {
        LocalDate day = date != null ? date : LocalDate.now(clock);
        LocalDateTime now = LocalDateTime.now(clock);
        Map<LocalDateTime, Long> booked = repository
                .findBySiteBetween(siteId, day.atStartOfDay(), day.plusDays(1).atStartOfDay()).stream()
                .filter(a -> a.getStatus() == AppointmentStatus.BOOKED)
                .collect(Collectors.groupingBy(Appointment::getSlotStart, Collectors.counting()));

        List<SlotResponse> slots = new ArrayList<>();
        for (LocalTime t = FIRST_SLOT; !t.isAfter(LAST_SLOT); t = t.plus(SLOT_LENGTH)) {
            LocalDateTime start = day.atTime(t);
            int remaining = start.isAfter(now)
                    ? (int) Math.max(0, slotCapacity - booked.getOrDefault(start, 0L))
                    : 0;
            slots.add(new SlotResponse(start, start.plus(SLOT_LENGTH), remaining));
        }
        return slots;
    }

    @Transactional
    public AppointmentResponse cancel(Long id) {
        Appointment appointment = find(id);
        ownershipGuard.checkOwnDonor(appointment.getDonorId());
        return transition(id, appointment, AppointmentStatus.CANCELLED);
    }

    /**
     * BOOKED → COMPLETED, committed on its own. Recording the donation is done afterwards by
     * {@link AppointmentCompletionService}, so a remote failure can't undo the completion.
     */
    @Transactional
    public AppointmentResponse complete(Long id) {
        return transition(id, find(id), AppointmentStatus.COMPLETED);
    }

    @Transactional
    public AppointmentResponse noShow(Long id) {
        return transition(id, find(id), AppointmentStatus.NO_SHOW);
    }

    private AppointmentResponse transition(Long id, Appointment appointment, AppointmentStatus target) {
        if (appointment.getStatus() != AppointmentStatus.BOOKED) {
            throw BookingConflictException.transition(id, appointment.getStatus(), target);
        }
        appointment.setStatus(target);
        Appointment saved = repository.saveAndFlush(appointment);
        log.info("Appointment {} -> {} (by {})", id, target, accessGuard.callerForLog());
        return AppointmentMapper.toResponse(saved);
    }

    private Appointment find(Long id) {
        return repository.findById(id).orElseThrow(() -> new AppointmentNotFoundException(id));
    }
}
