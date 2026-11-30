package com.medilink.stock.dto;

import java.util.List;

/** Stock of one site. Unknown site: siteName null and no items. */
public record SiteStockResponse(Long siteId, String siteName, List<StockItemResponse> items) {
}
