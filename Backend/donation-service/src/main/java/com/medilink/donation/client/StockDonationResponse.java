package com.medilink.donation.client;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import com.medilink.donation.model.BloodGroup;

/** Stock answer: {"siteId":2,"bloodGroup":"O-","quantity":6,"duplicate":false}. */
@JsonIgnoreProperties(ignoreUnknown = true)
public record StockDonationResponse(Long siteId, BloodGroup bloodGroup, Integer quantity, Boolean duplicate) {
}
