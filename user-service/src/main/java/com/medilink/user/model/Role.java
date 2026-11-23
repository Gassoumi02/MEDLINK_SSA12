package com.medilink.user.model;

public enum Role {
    DONOR,
    HOSPITAL,
    PHARMACY,
    ADMIN;

    public boolean isSite() {
        return this == HOSPITAL || this == PHARMACY;
    }
}
