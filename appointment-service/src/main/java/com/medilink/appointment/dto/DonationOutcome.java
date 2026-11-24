package com.medilink.appointment.dto;

import com.fasterxml.jackson.annotation.JsonInclude;

/**
 * "donation" part of the complete response:
 * {"recorded":true,"donationId":"...","stockUpdated":true} or {"recorded":false,"reason":"..."}.
 */
@JsonInclude(JsonInclude.Include.NON_NULL)
public record DonationOutcome(boolean recorded, String donationId, Boolean stockUpdated, String reason) {

    public static DonationOutcome recorded(String donationId, boolean stockUpdated) {
        return new DonationOutcome(true, donationId, stockUpdated, null);
    }

    public static DonationOutcome notRecorded(String reason) {
        return new DonationOutcome(false, null, null, reason);
    }
}
