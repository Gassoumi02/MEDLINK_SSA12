package com.medilink.stock.dto;

import com.medilink.stock.model.BloodGroup;
import com.medilink.stock.model.Site;
import com.medilink.stock.model.StockItem;
import com.medilink.stock.model.StockType;

import java.time.Instant;
import java.time.LocalDate;

public record StockItemResponse(
        String id,
        Long siteId,
        String siteName,
        StockType type,
        BloodGroup bloodGroup,
        String medicineName,
        int quantity,
        String unit,
        boolean surplus,
        LocalDate expiresAt,
        Instant updatedAt) {

    public static StockItemResponse from(StockItem i) {
        Site s = i.getSite();
        return new StockItemResponse(i.getId(), s == null ? null : s.getSiteId(), s == null ? null : s.getSiteName(),
                i.getType(), i.getBloodGroup(), i.getMedicineName(), i.getQuantity(), i.getUnit(),
                i.isSurplus(), i.getExpiresAt(), i.getUpdatedAt());
    }
}
