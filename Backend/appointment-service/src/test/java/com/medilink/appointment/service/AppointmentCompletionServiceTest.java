package com.medilink.appointment.service;

import com.medilink.appointment.client.DonationClient;
import com.medilink.appointment.client.DonationDto;
import com.medilink.appointment.client.NewDonation;
import com.medilink.appointment.client.UserClient;
import com.medilink.appointment.client.UserDto;
import com.medilink.appointment.dto.AppointmentResponse;
import com.medilink.appointment.dto.CompleteRequest;
import com.medilink.appointment.dto.CompletionResponse;
import com.medilink.appointment.exception.BookingConflictException;
import com.medilink.appointment.exception.DonationRejectedException;
import com.medilink.appointment.exception.DonationUnavailableException;
import com.medilink.appointment.exception.UserNotFoundException;
import com.medilink.appointment.exception.UserServiceUnavailableException;
import com.medilink.appointment.model.AppointmentStatus;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.time.Instant;
import java.time.LocalDateTime;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class AppointmentCompletionServiceTest {

    @Mock
    AppointmentService appointments;

    @Mock
    UserClient users;

    @Mock
    DonationClient donations;

    @InjectMocks
    AppointmentCompletionService completion;

    @BeforeEach
    void completed() {
        lenient().when(appointments.complete(7L)).thenReturn(new AppointmentResponse(7L, 5L, "req-1", 2L,
                LocalDateTime.of(2026, 11, 24, 9, 0), LocalDateTime.of(2026, 11, 24, 9, 30),
                AppointmentStatus.COMPLETED, null, Instant.EPOCH, Instant.EPOCH));
    }

    @Test
    void noBodyOnlyCompletesWithoutRemoteCalls() {
        CompletionResponse res = completion.complete(7L, null);
        assertThat(res.getAppointment().status()).isEqualTo(AppointmentStatus.COMPLETED);
        assertThat(res.getDonation()).isNull();
        verifyNoInteractions(users, donations);
    }

    @Test
    void recordDonationFalseOrMissingOnlyCompletes() {
        assertThat(completion.complete(7L, new CompleteRequest(false, 2)).getDonation()).isNull();
        assertThat(completion.complete(7L, new CompleteRequest(null, null)).getDonation()).isNull();
        verifyNoInteractions(users, donations);
    }

    @Test
    void recordDonationSendsTheDonationWithTheDonorsBloodGroup() {
        when(users.byId(5L)).thenReturn(new UserDto(5L, "donor", "DONOR", "O-"));
        when(donations.record(any())).thenReturn(new DonationDto("don-1", 5L, 7L, true));

        CompletionResponse res = completion.complete(7L, new CompleteRequest(true, 2));

        verify(donations).record(new NewDonation(5L, 2L, "O-", 2, "req-1", 7L));
        assertThat(res.getAppointment().status()).isEqualTo(AppointmentStatus.COMPLETED);
        assertThat(res.getDonation().recorded()).isTrue();
        assertThat(res.getDonation().donationId()).isEqualTo("don-1");
        assertThat(res.getDonation().stockUpdated()).isTrue();
        assertThat(res.getDonation().reason()).isNull();
    }

    @Test
    void quantityDefaultsToOne() {
        when(users.byId(5L)).thenReturn(new UserDto(5L, "donor", "DONOR", "O-"));
        when(donations.record(any())).thenReturn(new DonationDto("don-1", 5L, 7L, false));
        assertThat(completion.complete(7L, new CompleteRequest(true, null)).getDonation().stockUpdated()).isFalse();
        verify(donations).record(new NewDonation(5L, 2L, "O-", 1, "req-1", 7L));
    }

    @Test
    void donorNotEligibleGivesRecordedFalseWithDonationsReason() {
        when(users.byId(5L)).thenReturn(new UserDto(5L, "donor", "DONOR", "O-"));
        when(donations.record(any())).thenThrow(
                new DonationRejectedException("Donor 5 is not eligible until 2026-12-29"));

        CompletionResponse res = completion.complete(7L, new CompleteRequest(true, 1));

        assertThat(res.getAppointment().status()).isEqualTo(AppointmentStatus.COMPLETED);
        assertThat(res.getDonation().recorded()).isFalse();
        assertThat(res.getDonation().reason()).isEqualTo("Donor 5 is not eligible until 2026-12-29");
        assertThat(res.getDonation().donationId()).isNull();
    }

    @Test
    void donationDownGivesRecordedFalse() {
        when(users.byId(5L)).thenReturn(new UserDto(5L, "donor", "DONOR", "O-"));
        when(donations.record(any())).thenThrow(new DonationUnavailableException());
        CompletionResponse res = completion.complete(7L, new CompleteRequest(true, 1));
        assertThat(res.getDonation().recorded()).isFalse();
        assertThat(res.getDonation().reason()).isEqualTo("Donation service unavailable");
    }

    @Test
    void slowRecordFoundInTheHistoryIsConfirmed() {
        when(users.byId(5L)).thenReturn(new UserDto(5L, "donor", "DONOR", "O-"));
        when(donations.record(any())).thenThrow(new DonationUnavailableException());
        when(donations.byDonor(5L)).thenReturn(List.of(
                new DonationDto("other", 5L, 3L, true),
                new DonationDto("don-7", 5L, 7L, false)));

        CompletionResponse res = completion.complete(7L, new CompleteRequest(true, 1));

        assertThat(res.getDonation().recorded()).isTrue();
        assertThat(res.getDonation().donationId()).isEqualTo("don-7");
        assertThat(res.getDonation().stockUpdated()).isFalse();
        assertThat(res.getDonation().note()).isEqualTo("confirmed after a slow response");
        assertThat(res.getDonation().reason()).isNull();
    }

    @Test
    void historyWithoutThisAppointmentGivesRecordedFalse() {
        when(users.byId(5L)).thenReturn(new UserDto(5L, "donor", "DONOR", "O-"));
        when(donations.record(any())).thenThrow(new DonationUnavailableException());
        when(donations.byDonor(5L)).thenReturn(List.of(new DonationDto("other", 5L, 3L, true)));
        assertThat(completion.complete(7L, new CompleteRequest(true, 1)).getDonation().reason())
                .isEqualTo("Donation service unavailable");
    }

    @Test
    void failedHistoryLookupSaysTheDonationMayExist() {
        when(users.byId(5L)).thenReturn(new UserDto(5L, "donor", "DONOR", "O-"));
        when(donations.record(any())).thenThrow(new DonationUnavailableException());
        when(donations.byDonor(5L)).thenThrow(new DonationUnavailableException());
        CompletionResponse res = completion.complete(7L, new CompleteRequest(true, 1));
        assertThat(res.getDonation().recorded()).isFalse();
        assertThat(res.getDonation().reason()).isEqualTo("Donation service unavailable, the donation may still "
                + "have been recorded; check the donor's history");
    }

    @Test
    void rejectedDonationIsNotReconciled() {
        when(users.byId(5L)).thenReturn(new UserDto(5L, "donor", "DONOR", "O-"));
        when(donations.record(any())).thenThrow(new DonationRejectedException("Donor 5 is not eligible until 2026-12-29"));
        completion.complete(7L, new CompleteRequest(true, 1));
        verify(donations, never()).byDonor(any());
    }

    @Test
    void unexpectedDonationErrorGivesRecordedFalse() {
        when(users.byId(5L)).thenReturn(new UserDto(5L, "donor", "DONOR", "O-"));
        when(donations.record(any())).thenThrow(new IllegalStateException("boom"));
        assertThat(completion.complete(7L, new CompleteRequest(true, 1)).getDonation().reason())
                .isEqualTo("Donation service unavailable");
    }

    @Test
    void userDownGivesRecordedFalseWithoutCallingDonation() {
        when(users.byId(5L)).thenThrow(new UserServiceUnavailableException());
        CompletionResponse res = completion.complete(7L, new CompleteRequest(true, 1));
        assertThat(res.getAppointment().status()).isEqualTo(AppointmentStatus.COMPLETED);
        assertThat(res.getDonation().recorded()).isFalse();
        assertThat(res.getDonation().reason()).startsWith("User service unavailable");
        verifyNoInteractions(donations);
    }

    @Test
    void unknownDonorOrNoBloodGroupGivesRecordedFalse() {
        when(users.byId(5L)).thenThrow(new UserNotFoundException("user 5 has no MediLink profile"));
        assertThat(completion.complete(7L, new CompleteRequest(true, 1)).getDonation().reason())
                .isEqualTo("Donor 5 not found in the user service");

        reset(users);
        when(users.byId(5L)).thenReturn(new UserDto(5L, "donor", "DONOR", null));
        assertThat(completion.complete(7L, new CompleteRequest(true, 1)).getDonation().reason())
                .isEqualTo("Donor 5 has no blood group");
        verifyNoInteractions(donations);
    }

    @Test
    void appointmentThatCannotBeCompletedCallsNobody() {
        when(appointments.complete(8L)).thenThrow(BookingConflictException.transition(8L,
                AppointmentStatus.CANCELLED, AppointmentStatus.COMPLETED));
        assertThatThrownBy(() -> completion.complete(8L, new CompleteRequest(true, 1)))
                .isInstanceOf(BookingConflictException.class);
        verifyNoInteractions(users, donations);
    }
}
