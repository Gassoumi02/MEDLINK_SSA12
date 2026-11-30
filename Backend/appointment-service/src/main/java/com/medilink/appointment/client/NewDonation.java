package com.medilink.appointment.client;

/** Body of Donation {@code POST /api/donations}. */
public record NewDonation(Long donorId, Long siteId, String bloodGroup, Integer quantity,
                          String requestId, Long appointmentId) {
}
