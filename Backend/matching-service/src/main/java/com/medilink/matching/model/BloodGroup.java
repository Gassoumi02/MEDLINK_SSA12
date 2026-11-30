package com.medilink.matching.model;

import com.fasterxml.jackson.annotation.JsonCreator;
import com.fasterxml.jackson.annotation.JsonValue;

/**
 * ABO + Rh blood groups. Serialized in JSON as "O-", "AB+", ...
 * Accepts "O-", "O_NEG", "o neg", "ONEG" on input.
 */
public enum BloodGroup {
    A_POS("A+"), A_NEG("A-"),
    B_POS("B+"), B_NEG("B-"),
    AB_POS("AB+"), AB_NEG("AB-"),
    O_POS("O+"), O_NEG("O-");

    private final String label;

    BloodGroup(String label) {
        this.label = label;
    }

    @JsonValue
    public String getLabel() {
        return label;
    }

    @JsonCreator
    public static BloodGroup fromString(String value) {
        if (value == null || value.isBlank()) {
            return null;
        }
        String v = value.trim().toUpperCase().replace(" ", "").replace("_", "");
        for (BloodGroup g : values()) {
            String compactName = g.name().replace("_", "");
            if (g.label.equals(v) || compactName.equals(v)) {
                return g;
            }
        }
        throw new IllegalArgumentException("Unknown blood group: " + value
                + " (expected one of A+, A-, B+, B-, AB+, AB-, O+, O-)");
    }

    @Override
    public String toString() {
        return label;
    }
}
