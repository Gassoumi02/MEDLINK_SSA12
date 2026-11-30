package com.medilink.appointment.dto;

import com.fasterxml.jackson.annotation.JsonInclude;

/**
 * "donation" part of the complete response:
 * {"recorded":true,"donationId":"...","stockUpdated":true},
 * {"recorded":true,"donationId":"...","stockUpdated":true,"note":"confirmed after a slow response"}
 * or {"recorded":false,"reason":"..."}.
 */
@JsonInclude(JsonInclude.Include.NON_NULL)
public record DonationOutcome(boolean recorded, String donationId, Boolean stockUpdated, String reason, String note) {

    public static final String CONFIRMED_NOTE = "confirmed after a slow response";

    public static DonationOutcome recorded(String donationId, boolean stockUpdated) {
        return new DonationOutcome(true, donationId, stockUpdated, null, null);
    }

    /** The record call failed (timeout...), but the donation was found in the donor's history. */
    public static DonationOutcome confirmed(String donationId, boolean stockUpdated) {
        return new DonationOutcome(true, donationId, stockUpdated, null, CONFIRMED_NOTE);
    }

    public static DonationOutcome notRecorded(String reason) {
        return new DonationOutcome(false, null, null, reason, null);
    }
}
