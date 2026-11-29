package com.medilink.stock.dto;

import com.medilink.stock.model.StockMovement;

import java.time.Instant;

public record StockMovementResponse(String id, String itemId, String donationId, int delta, String reason,
                                    Instant at) {

    public static StockMovementResponse from(StockMovement m) {
        return new StockMovementResponse(m.getId(), m.getItem() == null ? null : m.getItem().getId(),
                m.getDonationId(), m.getDelta(), m.getReason(), m.getAt());
    }
}
