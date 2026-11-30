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
import com.medilink.appointment.model.Appointment;
import com.medilink.appointment.model.AppointmentStatus;
import com.medilink.appointment.repository.AppointmentRepository;
import com.medilink.appointment.security.AccessGuard;
import com.medilink.appointment.security.OwnershipGuard;
import org.springframework.security.access.AccessDeniedException;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.EnumSource;
import org.junit.jupiter.params.provider.ValueSource;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.time.Clock;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.time.ZonedDateTime;
import java.util.List;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class AppointmentServiceTest {

    private static final ZoneId TUNIS = ZoneId.of("Africa/Tunis");
    /** "Now" for every test: Monday 2026-11-23 10:00 in Tunis. */
    private static final Clock CLOCK = Clock.fixed(
            ZonedDateTime.of(2026, 11, 23, 10, 0, 0, 0, TUNIS).toInstant(), TUNIS);
    private static final LocalDate TODAY = LocalDate.of(2026, 11, 23);
    private static final LocalDate TOMORROW = TODAY.plusDays(1);
    private static final String REQ = "demo-o-neg-charles-nicolle";

    @Mock
    AppointmentRepository repository;

    @Mock
    MatchingClient matching;

    /** Plain mock: every ownership check passes unless a test makes it throw. */
    @Mock
    OwnershipGuard ownership;

    AppointmentService service;

    @BeforeEach
    void setUp() {
        service = new AppointmentService(repository, matching, new AccessGuard(false), ownership, CLOCK, 2);
    }

    // ---------- booking ----------

    @Test
    void bookSavesBookedAppointmentOfThirtyMinutes() {
        LocalDateTime start = TOMORROW.atTime(9, 30);
        notified(true);
        when(repository.save(any())).thenAnswer(inv -> withId(inv.getArgument(0), 1L));

        AppointmentResponse res = service.book(request(start));

        ArgumentCaptor<Appointment> saved = ArgumentCaptor.forClass(Appointment.class);
        verify(repository).save(saved.capture());
        assertThat(saved.getValue().getStatus()).isEqualTo(AppointmentStatus.BOOKED);
        assertThat(saved.getValue().getSlotEnd()).isEqualTo(TOMORROW.atTime(10, 0));
        assertThat(res.id()).isEqualTo(1L);
        assertThat(res.slotStart()).isEqualTo(start);
        assertThat(res.notes()).isEqualTo("first donation");
        verify(matching).notified(REQ, 5L);
    }

    @Test
    void firstAndLastSlotsOfTheDayAreAccepted() {
        notified(true);
        when(repository.save(any())).thenAnswer(inv -> withId(inv.getArgument(0), 1L));

        service.book(request(TOMORROW.atTime(8, 0)));
        service.book(request(TOMORROW.atTime(15, 30)));

        verify(repository, times(2)).save(any());
    }

    @Test
    void laterSlotTodayIsAccepted() {
        notified(true);
        when(repository.save(any())).thenAnswer(inv -> withId(inv.getArgument(0), 1L));
        service.book(request(TODAY.atTime(10, 30)));
        verify(repository).save(any());
    }

    @Test
    void pastSlotIsRejected() {
        assertThatThrownBy(() -> service.book(request(TODAY.minusDays(1).atTime(9, 0))))
                .isInstanceOf(InvalidSlotException.class).hasMessageContaining("future");
        verifyNoInteractions(matching);
        verify(repository, never()).save(any());
    }

    @Test
    void slotStartingNowIsRejected() {
        assertThatThrownBy(() -> service.book(request(TODAY.atTime(10, 0))))
                .isInstanceOf(InvalidSlotException.class).hasMessageContaining("future");
    }

    @Test
    void earlierSlotTodayIsRejected() {
        assertThatThrownBy(() -> service.book(request(TODAY.atTime(9, 30))))
                .isInstanceOf(InvalidSlotException.class).hasMessageContaining("future");
    }

    @ParameterizedTest
    @ValueSource(ints = {1, 15, 29, 45, 59})
    void slotOffBoundaryIsRejected(int minute) {
        assertThatThrownBy(() -> service.book(request(TOMORROW.atTime(9, minute))))
                .isInstanceOf(InvalidSlotException.class).hasMessageContaining("30-minute boundary");
        verifyNoInteractions(matching);
    }

    @Test
    void slotWithSecondsIsRejected() {
        assertThatThrownBy(() -> service.book(request(TOMORROW.atTime(9, 30, 15))))
                .isInstanceOf(InvalidSlotException.class).hasMessageContaining("30-minute boundary");
    }

    @ParameterizedTest
    @ValueSource(strings = {"00:00", "07:00", "07:30", "16:00", "16:30", "20:00", "23:30"})
    void slotOutsideOpeningHoursIsRejected(String time) {
        LocalDateTime start = TOMORROW.atTime(java.time.LocalTime.parse(time));
        assertThatThrownBy(() -> service.book(request(start)))
                .isInstanceOf(InvalidSlotException.class).hasMessageContaining("08:00 and 15:30");
        verifyNoInteractions(matching);
    }

    @Test
    void duplicateBookingForSameRequestIs409() {
        when(repository.existsByDonorIdAndRequestIdAndStatus(5L, REQ, AppointmentStatus.BOOKED)).thenReturn(true);
        assertThatThrownBy(() -> service.book(request(TOMORROW.atTime(9, 0))))
                .isInstanceOf(BookingConflictException.class)
                .hasMessage("Donor 5 already has a booked appointment for request " + REQ)
                .extracting("title").isEqualTo("Duplicate booking");
        verifyNoInteractions(matching);
        verify(repository, never()).save(any());
    }

    @Test
    void fullSlotIs409() {
        LocalDateTime start = TOMORROW.atTime(9, 0);
        when(repository.countBySiteIdAndSlotStartAndStatus(2L, start, AppointmentStatus.BOOKED)).thenReturn(2L);
        assertThatThrownBy(() -> service.book(request(start)))
                .isInstanceOf(BookingConflictException.class)
                .hasMessageStartingWith("Slot full")
                .extracting("title").isEqualTo("Slot full");
        verifyNoInteractions(matching);
        verify(repository, never()).save(any());
    }

    @Test
    void slotWithOnePlaceLeftAcceptsBooking() {
        LocalDateTime start = TOMORROW.atTime(9, 0);
        when(repository.countBySiteIdAndSlotStartAndStatus(2L, start, AppointmentStatus.BOOKED)).thenReturn(1L);
        notified(true);
        when(repository.save(any())).thenAnswer(inv -> withId(inv.getArgument(0), 3L));
        assertThat(service.book(request(start)).id()).isEqualTo(3L);
    }

    @Test
    void capacityComesFromConfiguration() {
        service = new AppointmentService(repository, matching, new AccessGuard(false), ownership, CLOCK, 1);
        LocalDateTime start = TOMORROW.atTime(9, 0);
        when(repository.countBySiteIdAndSlotStartAndStatus(2L, start, AppointmentStatus.BOOKED)).thenReturn(1L);
        assertThatThrownBy(() -> service.book(request(start))).hasMessageStartingWith("Slot full");
    }

    @Test
    void donorNotNotifiedIs409() {
        notified(false);
        assertThatThrownBy(() -> service.book(request(TOMORROW.atTime(9, 0))))
                .isInstanceOf(BookingConflictException.class)
                .hasMessage("Donor 5 was not notified for request " + REQ);
        verify(repository, never()).save(any());
    }

    @Test
    void matchingFallbackIs503() {
        when(matching.notified(REQ, 5L)).thenReturn(NotifiedResponse.unavailable(REQ, 5L));
        assertThatThrownBy(() -> service.book(request(TOMORROW.atTime(9, 0))))
                .isInstanceOf(MatchingUnavailableException.class)
                .hasMessage("Booking refused: matching service unavailable, please try again later");
        verify(repository, never()).save(any());
    }

    @Test
    void nullMatchingAnswerIs503() {
        when(matching.notified(anyString(), anyLong())).thenReturn(null);
        assertThatThrownBy(() -> service.book(request(TOMORROW.atTime(9, 0))))
                .isInstanceOf(MatchingUnavailableException.class);
    }

    // ---------- status transitions ----------

    @Test
    void cancelBookedAppointment() {
        stored(7L, AppointmentStatus.BOOKED);
        assertThat(service.cancel(7L).status()).isEqualTo(AppointmentStatus.CANCELLED);
    }

    @Test
    void completeBookedAppointment() {
        stored(7L, AppointmentStatus.BOOKED);
        assertThat(service.complete(7L).status()).isEqualTo(AppointmentStatus.COMPLETED);
    }

    @Test
    void noShowBookedAppointment() {
        stored(7L, AppointmentStatus.BOOKED);
        assertThat(service.noShow(7L).status()).isEqualTo(AppointmentStatus.NO_SHOW);
    }

    @ParameterizedTest
    @EnumSource(value = AppointmentStatus.class, names = {"CANCELLED", "COMPLETED", "NO_SHOW"})
    void onlyBookedAppointmentsCanMove(AppointmentStatus current) {
        stored(7L, current);
        assertThatThrownBy(() -> service.cancel(7L)).isInstanceOf(BookingConflictException.class)
                .hasMessageContaining("is " + current);
        assertThatThrownBy(() -> service.complete(7L)).isInstanceOf(BookingConflictException.class);
        assertThatThrownBy(() -> service.noShow(7L)).isInstanceOf(BookingConflictException.class);
        verify(repository, never()).saveAndFlush(any());
    }

    @Test
    void unknownAppointmentIs404() {
        when(repository.findById(99L)).thenReturn(Optional.empty());
        assertThatThrownBy(() -> service.getById(99L)).isInstanceOf(AppointmentNotFoundException.class)
                .hasMessage("Appointment 99 not found");
        assertThatThrownBy(() -> service.cancel(99L)).isInstanceOf(AppointmentNotFoundException.class);
    }

    // ---------- slots and lists ----------

    @Test
    void slotsCoverTheDayAndSubtractBookedOnly() {
        LocalDateTime nine = TOMORROW.atTime(9, 0);
        when(repository.findBySiteBetween(2L, TOMORROW.atStartOfDay(), TOMORROW.plusDays(1).atStartOfDay()))
                .thenReturn(List.of(
                        appt(1L, nine, AppointmentStatus.BOOKED),
                        appt(2L, nine, AppointmentStatus.CANCELLED),
                        appt(3L, TOMORROW.atTime(10, 0), AppointmentStatus.BOOKED),
                        appt(4L, TOMORROW.atTime(10, 0), AppointmentStatus.BOOKED)));

        List<SlotResponse> slots = service.slots(2L, TOMORROW);

        assertThat(slots).hasSize(16);
        assertThat(slots.get(0).start()).isEqualTo(TOMORROW.atTime(8, 0));
        assertThat(slots.get(0).end()).isEqualTo(TOMORROW.atTime(8, 30));
        assertThat(slots.get(15).start()).isEqualTo(TOMORROW.atTime(15, 30));
        assertThat(slots.get(15).end()).isEqualTo(TOMORROW.atTime(16, 0));
        assertThat(slots.get(0).remaining()).isEqualTo(2);
        assertThat(slots.get(2).remaining()).isEqualTo(1);   // 09:00: one booked, one cancelled
        assertThat(slots.get(4).remaining()).isZero();       // 10:00: full
    }

    @Test
    void pastSlotsOfTodayHaveNoPlaceLeftAndDefaultDateIsToday() {
        when(repository.findBySiteBetween(2L, TODAY.atStartOfDay(), TOMORROW.atStartOfDay())).thenReturn(List.of());

        List<SlotResponse> slots = service.slots(2L, null);

        assertThat(slots).hasSize(16);
        assertThat(slots.get(0).start().toLocalDate()).isEqualTo(TODAY);
        assertThat(slots.get(4).remaining()).isZero();   // 10:00 = now
        assertThat(slots.get(5).remaining()).isEqualTo(2); // 10:30
    }

    @Test
    void siteListUsesTheDayRangeWhenDateGiven() {
        when(repository.findBySiteBetween(2L, TOMORROW.atStartOfDay(), TOMORROW.plusDays(1).atStartOfDay()))
                .thenReturn(List.of(appt(1L, TOMORROW.atTime(9, 0), AppointmentStatus.BOOKED)));
        assertThat(service.bySite(2L, TOMORROW)).extracting(AppointmentResponse::id).containsExactly(1L);

        when(repository.findBySiteIdOrderBySlotStartAscIdAsc(2L)).thenReturn(List.of());
        assertThat(service.bySite(2L, null)).isEmpty();
    }

    @Test
    void donorListIsMapped() {
        when(repository.findByDonorIdOrderBySlotStartDescIdDesc(5L)).thenReturn(List.of(
                appt(2L, TOMORROW.atTime(10, 0), AppointmentStatus.BOOKED),
                appt(1L, TOMORROW.atTime(9, 0), AppointmentStatus.CANCELLED)));
        assertThat(service.byDonor(5L)).extracting(AppointmentResponse::id).containsExactly(2L, 1L);
    }

    // ---------- helpers ----------

    private void notified(boolean value) {
        when(matching.notified(REQ, 5L)).thenReturn(new NotifiedResponse(REQ, 5L, value));
    }

    // ---------- ownership (a donor acts only for himself) ----------

    @Test
    void bookChecksOwnershipBeforeAnythingElse() {
        doThrow(new AccessDeniedException(OwnershipGuard.MESSAGE)).when(ownership).checkOwnDonor(5L);
        assertThatThrownBy(() -> service.book(request(TOMORROW.atTime(9, 0))))
                .isInstanceOf(AccessDeniedException.class).hasMessage(OwnershipGuard.MESSAGE);
        verifyNoInteractions(repository, matching);
    }

    @Test
    void donorListChecksOwnershipOfThePathDonorId() {
        doThrow(new AccessDeniedException(OwnershipGuard.MESSAGE)).when(ownership).checkOwnDonor(6L);
        assertThatThrownBy(() -> service.byDonor(6L)).isInstanceOf(AccessDeniedException.class);
        verifyNoInteractions(repository);
    }

    @Test
    void cancelChecksOwnershipOfTheAppointmentsDonor() {
        stored(7L, AppointmentStatus.BOOKED); // donor 5
        doThrow(new AccessDeniedException(OwnershipGuard.MESSAGE)).when(ownership).checkOwnDonor(5L);
        assertThatThrownBy(() -> service.cancel(7L)).isInstanceOf(AccessDeniedException.class);
        verify(repository, never()).saveAndFlush(any());
    }

    @Test
    void cancelOfOwnAppointmentPasses() {
        stored(7L, AppointmentStatus.BOOKED);
        assertThat(service.cancel(7L).status()).isEqualTo(AppointmentStatus.CANCELLED);
        verify(ownership).checkOwnDonor(5L);
    }

    @Test
    void completeIsNotOwnershipChecked() {
        stored(7L, AppointmentStatus.BOOKED);
        service.complete(7L);
        verifyNoInteractions(ownership);
    }

    private void stored(Long id, AppointmentStatus status) {
        when(repository.findById(id)).thenReturn(Optional.of(appt(id, TOMORROW.atTime(9, 0), status)));
        lenient().when(repository.saveAndFlush(any())).thenAnswer(inv -> inv.getArgument(0));
    }

    private static AppointmentRequest request(LocalDateTime start) {
        return new AppointmentRequest(5L, REQ, 2L, start, "first donation");
    }

    private static Appointment appt(Long id, LocalDateTime start, AppointmentStatus status) {
        return Appointment.builder().id(id).donorId(5L).requestId(REQ).siteId(2L)
                .slotStart(start).slotEnd(start.plusMinutes(30)).status(status).build();
    }

    private static Appointment withId(Appointment a, Long id) {
        a.setId(id);
        return a;
    }
}
