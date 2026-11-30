package com.medilink.request.exception;

/** The User service answered exists=false for this site (400). */
public class SiteNotFoundException extends RuntimeException {
    public SiteNotFoundException(Long siteId) {
        super("Site " + siteId + " not found");
    }
}
