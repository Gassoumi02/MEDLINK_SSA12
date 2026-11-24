package com.medilink.stock.dto;

import com.medilink.stock.model.BloodGroup;

/** quantity = the site's stock of that blood group after the call. */
public record DonationStockResponse(Long siteId, BloodGroup bloodGroup, int quantity, boolean duplicate) {
}
