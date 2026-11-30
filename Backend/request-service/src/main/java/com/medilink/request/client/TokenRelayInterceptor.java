package com.medilink.request.client;

import feign.RequestInterceptor;
import feign.RequestTemplate;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.http.HttpHeaders;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationToken;
import org.springframework.stereotype.Component;
import org.springframework.web.context.request.RequestAttributes;
import org.springframework.web.context.request.RequestContextHolder;
import org.springframework.web.context.request.ServletRequestAttributes;

/**
 * Token relay: copies the caller's Authorization header onto every outgoing Feign call,
 * so downstream services see the same JWT. Falls back to the JWT held in the security context.
 * Works inside the circuit breaker thread thanks to {@link ContextPropagatingExecutorService}.
 */
@Component
public class TokenRelayInterceptor implements RequestInterceptor {

    @Override
    public void apply(RequestTemplate template) {
        if (template.headers().containsKey(HttpHeaders.AUTHORIZATION)) {
            return;
        }
        String header = fromCurrentRequest();
        if (header == null) {
            header = fromSecurityContext();
        }
        if (header != null) {
            template.header(HttpHeaders.AUTHORIZATION, header);
        }
    }

    private static String fromCurrentRequest() {
        RequestAttributes attributes = RequestContextHolder.getRequestAttributes();
        if (attributes instanceof ServletRequestAttributes servlet) {
            HttpServletRequest request = servlet.getRequest();
            String header = request.getHeader(HttpHeaders.AUTHORIZATION);
            return header == null || header.isBlank() ? null : header;
        }
        return null;
    }

    private static String fromSecurityContext() {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth instanceof JwtAuthenticationToken jwt) {
            return "Bearer " + jwt.getToken().getTokenValue();
        }
        return null;
    }
}
