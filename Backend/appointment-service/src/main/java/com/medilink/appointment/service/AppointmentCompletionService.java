package com.medilink.appointment.service;

import com.medilink.appointment.client.DonationClient;
import com.medilink.appointment.client.DonationDto;
import com.medilink.appointment.client.NewDonation;
import com.medilink.appointment.client.UserClient;
import com.medilink.appointment.client.UserDto;
import com.medilink.appointment.dto.AppointmentResponse;
import com.medilink.appointment.dto.CompleteRequest;
import com.medilink.appointment.dto.CompletionResponse;
import com.medilink.appointment.dto.DonationOutcome;
import com.medilink.appointment.exception.DonationRejectedException;
import com.medilink.appointment.exception.DonationUnavailableException;
import com.medilink.appointment.exception.UserNotFoundException;
import com.medilink.appointment.exception.UserServiceUnavailableException;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;

import java.util.List;
import java.util.Objects;
import java.util.Optional;

/**
 * {@code PATCH /api/appointments/{id}/complete}. Order matters:
 * <ol>
 *   <li>the appointment becomes COMPLETED in its own transaction, committed before any remote call
 *       (404 / 409 stop here, and nothing is sent to Donation);</li>
 *   <li>only then, if asked, the donor's blood group is read from User and the donation is sent to Donation.
 *       Any failure there gives {@code "donation":{"recorded":false,"reason":...}}; the appointment stays COMPLETED.</li>
 * </ol>
 * Not transactional on purpose: remote calls never hold a database transaction and can't roll the completion back.
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class AppointmentCompletionService {

    /** recorded:false reason when neither the record call nor the history lookup answered. */
    public static final String UNKNOWN_OUTCOME =
            "Donation service unavailable, the donation may still have been recorded; check the donor's history";

    private final AppointmentService appointments;
    private final UserClient userClient;
    private final DonationClient donationClient;

    public CompletionResponse complete(Long id, CompleteRequest request) {
        AppointmentResponse completed = appointments.complete(id);
        if (request == null || !request.wantsDonation()) {
            return new CompletionResponse(completed, null);
        }
        return new CompletionResponse(completed, recordDonation(completed, request.quantityOrDefault()));
    }

    /** Never throws: every failure becomes recorded:false with a reason. */
    DonationOutcome recordDonation(AppointmentResponse appointment, int quantity) {
        String bloodGroup;
        try {
            UserDto donor = userClient.byId(appointment.donorId());
            bloodGroup = donor == null ? null : donor.bloodGroup();
        } catch (UserNotFoundException e) {
            return notRecorded(appointment, "Donor " + appointment.donorId() + " not found in the user service");
        } catch (UserServiceUnavailableException e) {
            return notRecorded(appointment, "User service unavailable: blood group of donor "
                    + appointment.donorId() + " unknown");
        } catch (RuntimeException e) {
            log.warn("Unexpected error reading donor {}", appointment.donorId(), e);
            return notRecorded(appointment, "User service unavailable: blood group of donor "
                    + appointment.donorId() + " unknown");
        }
        if (bloodGroup == null || bloodGroup.isBlank()) {
            return notRecorded(appointment, "Donor " + appointment.donorId() + " has no blood group");
        }

        try {
            DonationDto donation = donationClient.record(new NewDonation(appointment.donorId(),
                    appointment.siteId(), bloodGroup, quantity, appointment.requestId(), appointment.id()));
            if (donation == null || donation.id() == null) {
                return reconcile(appointment);
            }
            log.info("Appointment {}: donation {} recorded (stockUpdated={})", appointment.id(), donation.id(),
                    donation.stockUpdated());
            return DonationOutcome.recorded(donation.id(), donation.stockUpdated());
        } catch (DonationRejectedException e) {
            return notRecorded(appointment, e.getMessage());
        } catch (DonationUnavailableException e) {
            return reconcile(appointment);
        } catch (RuntimeException e) {
            log.warn("Unexpected error recording the donation of appointment {}", appointment.id(), e);
            return reconcile(appointment);
        }
    }

    /**
     * The record call timed out or failed, but Donation may have saved the donation anyway (slow Elasticsearch
     * + Stock). Look it up in the donor's history (GET /api/donations/donor/{donorId}) by appointmentId:
     * found → recorded:true with a note; not found → recorded:false "Donation service unavailable";
     * lookup failed too → recorded:false, "may still have been recorded".
     */
    DonationOutcome reconcile(AppointmentResponse appointment) {
        List<DonationDto> history;
        try {
            history = donationClient.byDonor(appointment.donorId());
        } catch (RuntimeException e) {
            return notRecorded(appointment, UNKNOWN_OUTCOME);
        }
        if (history == null) {
            return notRecorded(appointment, UNKNOWN_OUTCOME);
        }
        Optional<DonationDto> found = history.stream()
                .filter(d -> d != null && d.id() != null && Objects.equals(d.appointmentId(), appointment.id()))
                .findFirst();
        if (found.isPresent()) {
            log.info("Appointment {}: donation {} confirmed in the donor's history after a slow response",
                    appointment.id(), found.get().id());
            return DonationOutcome.confirmed(found.get().id(), found.get().stockUpdated());
        }
        return notRecorded(appointment, DonationUnavailableException.MESSAGE);
    }

    private static DonationOutcome notRecorded(AppointmentResponse appointment, String reason) {
        log.warn("Appointment {} COMPLETED but donation not recorded: {}", appointment.id(), reason);
        return DonationOutcome.notRecorded(reason);
    }
}
