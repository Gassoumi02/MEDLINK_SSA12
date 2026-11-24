package com.medilink.donation.model;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;
import org.springframework.data.annotation.Id;
import org.springframework.data.elasticsearch.annotations.DateFormat;
import org.springframework.data.elasticsearch.annotations.Document;
import org.springframework.data.elasticsearch.annotations.Field;
import org.springframework.data.elasticsearch.annotations.FieldType;

import java.time.Instant;

/**
 * A blood donation (Elasticsearch index "donations").
 * The same class is used by the in-memory store (dev profile and tests).
 * createIndex=false: the index and its mapping are created on first use by ElasticsearchDonationStore,
 * so the service starts even if Elasticsearch is not up yet.
 */
@Data
@Builder(toBuilder = true)
@NoArgsConstructor
@AllArgsConstructor
@Document(indexName = Donation.INDEX, createIndex = false)
public class Donation {

    public static final String INDEX = "donations";

    @Id
    private String id;

    @Field(type = FieldType.Long)
    private Long donorId;

    @Field(type = FieldType.Long)
    private Long siteId;

    @Field(type = FieldType.Keyword)
    private String requestId;

    @Field(type = FieldType.Long)
    private Long appointmentId;

    /** Stored as the enum name ("O_NEG"), keyword field, exposed as "O-" in JSON. */
    @Field(type = FieldType.Keyword)
    private BloodGroup bloodGroup;

    @Field(type = FieldType.Integer)
    private int quantity;

    @Field(type = FieldType.Date, format = {DateFormat.date_optional_time, DateFormat.epoch_millis})
    private Instant donatedAt;

    @Field(type = FieldType.Boolean)
    private boolean stockUpdated;

    @Field(type = FieldType.Integer)
    private int stockRetries;

    @Field(type = FieldType.Text)
    private String notes;

    @Field(type = FieldType.Date, format = {DateFormat.date_optional_time, DateFormat.epoch_millis})
    private Instant createdAt;
}
