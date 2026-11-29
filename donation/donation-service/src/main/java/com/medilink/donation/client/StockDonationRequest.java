package com.medilink.donation.client;

import com.medilink.donation.model.BloodGroup;
import com.medilink.donation.model.Donation;

/** Body of POST /api/stocks/blood/donations: {"donationId":"...","siteId":2,"bloodGroup":"O-","quantity":1}. */
public record StockDonationRequest(String donationId, Long siteId, BloodGroup bloodGroup, int quantity) {

    public static StockDonationRequest of(Donation d) {
        return new StockDonationRequest(d.getId(), d.getSiteId(), d.getBloodGroup(), d.getQuantity());
    }
}
