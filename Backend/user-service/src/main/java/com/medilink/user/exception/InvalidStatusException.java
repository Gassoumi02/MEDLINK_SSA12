package com.medilink.user.exception;

import com.medilink.user.model.UserStatus;

/** The user is not in the status the action needs, e.g. approving a site that is not pending (409). */
public class InvalidStatusException extends RuntimeException {
    public InvalidStatusException(Long id, UserStatus status) {
        super("User " + id + " is " + status + ", not PENDING_VERIFICATION");
    }
}
