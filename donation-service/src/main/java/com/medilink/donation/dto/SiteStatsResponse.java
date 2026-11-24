package com.medilink.donation.dto;

import java.util.Map;

/** {"siteId":2,"total":12,"byBloodGroup":{"A+":0,...,"O-":4}}: all 8 groups, in A+..O- order. */
public record SiteStatsResponse(Long siteId, long total, Map<String, Long> byBloodGroup) {
}
