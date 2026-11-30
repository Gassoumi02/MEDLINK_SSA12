package com.medilink.matching.exception;

/** 404: unknown request, never-matched request or unknown alert. The title says which. */
public class NotFoundException extends RuntimeException {

    private final String title;

    public NotFoundException(String title, String detail) {
        super(detail);
        this.title = title;
    }

    public String getTitle() {
        return title;
    }

    public static NotFoundException request(String requestId) {
        return new NotFoundException("Request not found", "Request " + requestId + " not found");
    }

    public static NotFoundException match(String requestId) {
        return new NotFoundException("Match not found", "Request " + requestId + " was never matched");
    }

    public static NotFoundException alert(Long donorId, String alertId) {
        return new NotFoundException("Alert not found", "Alert " + alertId + " not found for donor " + donorId);
    }
}
