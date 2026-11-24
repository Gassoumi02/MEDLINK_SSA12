package com.medilink.appointment.mapper;

import com.medilink.appointment.dto.AppointmentResponse;
import com.medilink.appointment.model.Appointment;

public final class AppointmentMapper {

    private AppointmentMapper() {
    }

    public static AppointmentResponse toResponse(Appointment a) {
        return new AppointmentResponse(a.getId(), a.getDonorId(), a.getRequestId(), a.getSiteId(),
                a.getSlotStart(), a.getSlotEnd(), a.getStatus(), a.getNotes(), a.getCreatedAt(), a.getUpdatedAt());
    }
}
