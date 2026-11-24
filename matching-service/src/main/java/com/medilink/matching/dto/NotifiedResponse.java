package com.medilink.matching.dto;

/** Answer of the endpoint Appointment calls before booking a slot. */
public record NotifiedResponse(String requestId, Long donorId, boolean notified) {
}
