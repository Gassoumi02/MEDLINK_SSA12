package com.medilink.request.client;

import org.springframework.security.core.context.SecurityContext;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.context.request.RequestAttributes;
import org.springframework.web.context.request.RequestContextHolder;

import java.util.List;
import java.util.concurrent.AbstractExecutorService;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.TimeUnit;

/**
 * The Resilience4j time limiter runs Feign calls on another thread, where the thread-bound
 * request attributes and security context are missing. This executor copies both from the
 * submitting thread, so the token relay still finds the caller's Authorization header.
 */
public class ContextPropagatingExecutorService extends AbstractExecutorService {

    private final ExecutorService delegate;

    public ContextPropagatingExecutorService(ExecutorService delegate) {
        this.delegate = delegate;
    }

    @Override
    public void execute(Runnable command) {
        RequestAttributes attributes = RequestContextHolder.getRequestAttributes();
        SecurityContext securityContext = SecurityContextHolder.getContext();
        delegate.execute(() -> {
            RequestAttributes previousAttributes = RequestContextHolder.getRequestAttributes();
            SecurityContext previousContext = SecurityContextHolder.getContext();
            RequestContextHolder.setRequestAttributes(attributes);
            SecurityContextHolder.setContext(securityContext);
            try {
                command.run();
            } finally {
                RequestContextHolder.setRequestAttributes(previousAttributes);
                SecurityContextHolder.setContext(previousContext);
            }
        });
    }

    @Override
    public void shutdown() {
        delegate.shutdown();
    }

    @Override
    public List<Runnable> shutdownNow() {
        return delegate.shutdownNow();
    }

    @Override
    public boolean isShutdown() {
        return delegate.isShutdown();
    }

    @Override
    public boolean isTerminated() {
        return delegate.isTerminated();
    }

    @Override
    public boolean awaitTermination(long timeout, TimeUnit unit) throws InterruptedException {
        return delegate.awaitTermination(timeout, unit);
    }
}
