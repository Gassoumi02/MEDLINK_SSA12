package com.medilink.request.client;

import feign.RequestTemplate;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.web.context.request.RequestContextHolder;
import org.springframework.web.context.request.ServletRequestAttributes;

import java.util.concurrent.Executors;
import java.util.concurrent.Future;

import static org.assertj.core.api.Assertions.assertThat;

class ClientUnitTest {

    @AfterEach
    void clear() {
        RequestContextHolder.resetRequestAttributes();
    }

    @Test
    void fallbackNeverThrowsAndMarksUnavailable() {
        UserClient fallback = new UserClientFallbackFactory().create(new RuntimeException("connection refused"));
        SiteCheck check = fallback.siteExists(2L);
        assertThat(check.unavailable()).isTrue();
        assertThat(check.exists()).isFalse();
        assertThat(check.id()).isEqualTo(2L);
    }

    @Test
    void tokenRelayCopiesIncomingAuthorizationHeader() {
        MockHttpServletRequest incoming = new MockHttpServletRequest();
        incoming.addHeader("Authorization", "Bearer abc");
        RequestContextHolder.setRequestAttributes(new ServletRequestAttributes(incoming));

        RequestTemplate outgoing = new RequestTemplate();
        new TokenRelayInterceptor().apply(outgoing);

        assertThat(outgoing.headers().get("Authorization")).containsExactly("Bearer abc");
    }

    @Test
    void tokenRelayDoesNothingWithoutIncomingRequest() {
        RequestTemplate outgoing = new RequestTemplate();
        new TokenRelayInterceptor().apply(outgoing);
        assertThat(outgoing.headers()).doesNotContainKey("Authorization");
    }

    @Test
    void executorPropagatesRequestContextToWorkerThread() throws Exception {
        MockHttpServletRequest incoming = new MockHttpServletRequest();
        incoming.addHeader("Authorization", "Bearer xyz");
        RequestContextHolder.setRequestAttributes(new ServletRequestAttributes(incoming));
        ContextPropagatingExecutorService executor =
                new ContextPropagatingExecutorService(Executors.newSingleThreadExecutor());
        try {
            Future<String> header = executor.submit(() -> {
                RequestTemplate t = new RequestTemplate();
                new TokenRelayInterceptor().apply(t);
                return t.headers().get("Authorization").iterator().next();
            });
            assertThat(header.get()).isEqualTo("Bearer xyz");

            // The worker thread is cleaned up after the task.
            RequestContextHolder.resetRequestAttributes();
            Future<Boolean> leaked = executor.submit(() -> RequestContextHolder.getRequestAttributes() != null);
            assertThat(leaked.get()).isFalse();
        } finally {
            executor.shutdownNow();
        }
    }
}
