package com.medilink.request.model;

import lombok.*;
import org.springframework.data.annotation.Id;
import org.springframework.data.mongodb.core.index.CompoundIndex;
import org.springframework.data.mongodb.core.index.Indexed;
import org.springframework.data.mongodb.core.mapping.Document;

import java.time.Instant;

/**
 * A blood need published by a hospital or a pharmacy.
 * siteName / latitude / longitude are copied from the User service when the site is verified
 * (null while the request is TO_VERIFY). Timestamps are set by the service.
 */
@Document(collection = "blood_requests")
@CompoundIndex(name = "idx_status_urgency", def = "{'status': 1, 'urgency': 1, 'createdAt': 1}")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class BloodRequest {

    @Id
    private String id;

    @Indexed
    private Long siteId;

    private String siteName;

    private Double latitude;

    private Double longitude;

    private BloodGroup bloodGroup;

    /** Number of units needed (>= 1). */
    private int quantity;

    private Urgency urgency;

    private RequestStatus status;

    private String notes;

    /** Optional deadline. */
    private Instant neededBy;

    private Instant createdAt;

    private Instant updatedAt;

    public boolean hasPosition() {
        return latitude != null && longitude != null;
    }
}
