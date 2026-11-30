package com.medilink.appointment.client;

import feign.RequestTemplate;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.web.context.request.RequestContextHolder;
import org.springframework.web.context.request.ServletRequestAttributes;

import static org.assertj.core.api.Assertions.assertThat;

class TokenRelayInterceptorTest {

    private final TokenRelayInterceptor interceptor = new TokenRelayInterceptor();

    @AfterEach
    void clear() {
        RequestContextHolder.resetRequestAttributes();
    }

    @Test
    void copiesIncomingAuthorizationHeader() {
        MockHttpServletRequest incoming = new MockHttpServletRequest();
        incoming.addHeader("Authorization", "Bearer abc");
        RequestContextHolder.setRequestAttributes(new ServletRequestAttributes(incoming));

        RequestTemplate template = new RequestTemplate();
        interceptor.apply(template);

        assertThat(template.headers().get("Authorization")).containsExactly("Bearer abc");
    }

    @Test
    void doesNothingOutsideAnHttpRequestOrWithoutHeader() {
        RequestTemplate template = new RequestTemplate();
        interceptor.apply(template);
        assertThat(template.headers()).doesNotContainKey("Authorization");

        RequestContextHolder.setRequestAttributes(new ServletRequestAttributes(new MockHttpServletRequest()));
        interceptor.apply(template);
        assertThat(template.headers()).doesNotContainKey("Authorization");
    }

    @Test
    void fallbackAnswersUnknown() {
        NotifiedResponse res = new MatchingClientFallbackFactory()
                .create(new RuntimeException("down")).notified("r1", 5L);
        assertThat(res.isUnavailable()).isTrue();
        assertThat(res.requestId()).isEqualTo("r1");
        assertThat(res.donorId()).isEqualTo(5L);
    }
}
