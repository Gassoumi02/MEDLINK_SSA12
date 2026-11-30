package com.medilink.appointment.exception;

/** Donation answered 4xx (409 donor not eligible, 400 invalid data); the message is Donation's detail. */
public class DonationRejectedException extends RuntimeException {

    public DonationRejectedException(String reason) {
        super(reason);
    }
}
