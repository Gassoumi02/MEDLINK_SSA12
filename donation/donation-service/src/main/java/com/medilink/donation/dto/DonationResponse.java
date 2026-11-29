package com.medilink.donation.dto;

import com.medilink.donation.model.BloodGroup;
import com.medilink.donation.model.Donation;

import java.time.Instant;

/** Donation JSON returned by every endpoint. */
public record DonationResponse(
        String id,
        Long donorId,
        Long siteId,
        String requestId,
        Long appointmentId,
        BloodGroup bloodGroup,
        int quantity,
        Instant donatedAt,
        boolean stockUpdated,
        int stockRetries,
        String notes,
        Instant createdAt) {

    public static DonationResponse from(Donation d) {
        return new DonationResponse(d.getId(), d.getDonorId(), d.getSiteId(), d.getRequestId(),
                d.getAppointmentId(), d.getBloodGroup(), d.getQuantity(), d.getDonatedAt(),
                d.isStockUpdated(), d.getStockRetries(), d.getNotes(), d.getCreatedAt());
    }
}
