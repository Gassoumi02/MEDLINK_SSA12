package com.medilink.matching.exception;

/** 503: Request or User service is down, the matching can't be done now. */
public class MatchingPostponedException extends RuntimeException {

    public MatchingPostponedException(String service) {
        super("Matching postponed: " + service + " service unavailable");
    }
}
