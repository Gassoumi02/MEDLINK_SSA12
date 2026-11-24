package com.medilink.appointment.exception;

import org.springframework.http.HttpStatus;
import org.springframework.http.ProblemDetail;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.MissingServletRequestParameterException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.method.annotation.MethodArgumentTypeMismatchException;

import java.util.LinkedHashMap;
import java.util.Map;

@RestControllerAdvice
public class GlobalExceptionHandler {

    @ExceptionHandler(AppointmentNotFoundException.class)
    public ProblemDetail notFound(AppointmentNotFoundException ex) {
        return problem(HttpStatus.NOT_FOUND, "Appointment not found", ex.getMessage());
    }

    @ExceptionHandler(InvalidSlotException.class)
    public ProblemDetail invalidSlot(InvalidSlotException ex) {
        return problem(HttpStatus.BAD_REQUEST, "Invalid slot", ex.getMessage());
    }

    @ExceptionHandler(BookingConflictException.class)
    public ProblemDetail conflict(BookingConflictException ex) {
        return problem(HttpStatus.CONFLICT, ex.getTitle(), ex.getMessage());
    }

    @ExceptionHandler(MatchingUnavailableException.class)
    public ProblemDetail matchingDown(MatchingUnavailableException ex) {
        return problem(HttpStatus.SERVICE_UNAVAILABLE, "Matching service unavailable", ex.getMessage());
    }

    @ExceptionHandler(UserServiceUnavailableException.class)
    public ProblemDetail userDown(UserServiceUnavailableException ex) {
        return problem(HttpStatus.SERVICE_UNAVAILABLE, "User service unavailable", ex.getMessage());
    }

    @ExceptionHandler(MethodArgumentNotValidException.class)
    public ProblemDetail validation(MethodArgumentNotValidException ex) {
        Map<String, String> errors = new LinkedHashMap<>();
        ex.getBindingResult().getFieldErrors()
                .forEach(e -> errors.putIfAbsent(e.getField(), e.getDefaultMessage()));
        ProblemDetail pd = problem(HttpStatus.BAD_REQUEST, "Validation failed", "One or more fields are invalid");
        pd.setProperty("errors", errors);
        return pd;
    }

    @ExceptionHandler({HttpMessageNotReadableException.class, MethodArgumentTypeMismatchException.class,
            MissingServletRequestParameterException.class, IllegalArgumentException.class})
    public ProblemDetail badInput(Exception ex) {
        String detail = ex.getMessage();
        Throwable root = ex;
        while (root.getCause() != null && root.getCause() != root) {
            root = root.getCause();
        }
        if (root instanceof IllegalArgumentException && root.getMessage() != null) {
            detail = root.getMessage();
        }
        return problem(HttpStatus.BAD_REQUEST, "Bad request", detail);
    }

    @ExceptionHandler(AccessDeniedException.class)
    public ProblemDetail accessDenied(AccessDeniedException ex) {
        return problem(HttpStatus.FORBIDDEN, "Forbidden", ex.getMessage());
    }

    private static ProblemDetail problem(HttpStatus status, String title, String detail) {
        ProblemDetail pd = ProblemDetail.forStatusAndDetail(status, detail);
        pd.setTitle(title);
        return pd;
    }
}
