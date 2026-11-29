package com.medilink.donation.exception;

public class DonationNotFoundException extends RuntimeException {

    public DonationNotFoundException(String id) {
        super("Donation " + id + " not found");
    }
}
