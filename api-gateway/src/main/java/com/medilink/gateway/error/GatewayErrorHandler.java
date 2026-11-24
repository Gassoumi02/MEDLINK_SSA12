package com.medilink.gateway.error;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.web.reactive.error.ErrorWebExceptionHandler;
import org.springframework.cloud.gateway.route.Route;
import org.springframework.cloud.gateway.support.NotFoundException;
import org.springframework.cloud.gateway.support.ServerWebExchangeUtils;
import org.springframework.core.annotation.Order;
import org.springframework.http.HttpStatus;
import org.springframework.http.HttpStatusCode;
import org.springframework.http.MediaType;
import org.springframework.http.ProblemDetail;
import org.springframework.http.server.reactive.ServerHttpResponse;
import org.springframework.stereotype.Component;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.web.server.ServerWebExchange;
import reactor.core.publisher.Mono;

import java.net.ConnectException;
import java.net.URI;
import java.net.UnknownHostException;
import java.nio.channels.UnresolvedAddressException;

/**
 * Turns gateway errors into RFC 7807 ProblemDetail JSON, never a stack trace.
 * A downstream service that is not registered or refuses the connection gives
 * 503 {"title":"Service unavailable","detail":"<service> is unavailable, please try again later"}.
 */
@Component
@Order(-2) // before Spring Boot's DefaultErrorWebExceptionHandler (-1)
public class GatewayErrorHandler implements ErrorWebExceptionHandler {

    private static final Logger log = LoggerFactory.getLogger(GatewayErrorHandler.class);

    private final ObjectMapper objectMapper;

    public GatewayErrorHandler(ObjectMapper objectMapper) {
        this.objectMapper = objectMapper;
    }

    @Override
    public Mono<Void> handle(ServerWebExchange exchange, Throwable ex) {
        ServerHttpResponse response = exchange.getResponse();
        if (response.isCommitted()) {
            return Mono.error(ex);
        }

        ProblemDetail problem;
        if (isServiceUnavailable(ex)) {
            String service = serviceName(exchange);
            log.warn("{} unavailable for {}: {}", service, exchange.getRequest().getPath(), ex.toString());
            problem = ProblemDetail.forStatusAndDetail(HttpStatus.SERVICE_UNAVAILABLE,
                    service + " is unavailable, please try again later");
            problem.setTitle("Service unavailable");
        } else if (ex instanceof ResponseStatusException rse) {
            HttpStatusCode status = rse.getStatusCode();
            problem = ProblemDetail.forStatusAndDetail(status,
                    rse.getReason() != null ? rse.getReason() : defaultReason(status));
            problem.setTitle(defaultReason(status));
        } else {
            log.error("Gateway error on {}", exchange.getRequest().getPath(), ex);
            problem = ProblemDetail.forStatusAndDetail(HttpStatus.INTERNAL_SERVER_ERROR, "Unexpected gateway error");
            problem.setTitle("Internal Server Error");
        }
        problem.setInstance(URI.create(exchange.getRequest().getPath().value()));

        byte[] body;
        try {
            body = objectMapper.writeValueAsBytes(problem);
        } catch (Exception e) {
            return Mono.error(ex);
        }
        response.setStatusCode(HttpStatusCode.valueOf(problem.getStatus()));
        response.getHeaders().setContentType(MediaType.APPLICATION_PROBLEM_JSON);
        response.getHeaders().setContentLength(body.length);
        return response.writeWith(Mono.just(response.bufferFactory().wrap(body)));
    }

    static boolean isServiceUnavailable(Throwable ex) {
        if (ex instanceof NotFoundException nfe && nfe.getStatusCode().value() == 503) {
            return true; // lb:// with no registered instance
        }
        if (ex instanceof ResponseStatusException rse && rse.getStatusCode().value() == 503) {
            return true;
        }
        for (Throwable t = ex; t != null; t = t.getCause()) {
            if (t instanceof ConnectException || t instanceof UnknownHostException
                    || t instanceof UnresolvedAddressException) {
                return true;
            }
            if (t.getCause() == t) {
                break;
            }
        }
        return false;
    }

    /** Route id "user-service" or "user-service-docs" → "user-service". */
    static String serviceName(ServerWebExchange exchange) {
        Route route = exchange.getAttribute(ServerWebExchangeUtils.GATEWAY_ROUTE_ATTR);
        if (route == null) {
            return "The service";
        }
        String id = route.getId();
        return id.endsWith("-docs") ? id.substring(0, id.length() - "-docs".length()) : id;
    }

    private static String defaultReason(HttpStatusCode status) {
        HttpStatus resolved = HttpStatus.resolve(status.value());
        return resolved != null ? resolved.getReasonPhrase() : "Error";
    }
}
