package com.medilink.matching.client;

import lombok.extern.slf4j.Slf4j;
import org.springframework.cloud.openfeign.FallbackFactory;
import org.springframework.http.ResponseEntity;
import org.springframework.stereotype.Component;

import java.util.List;

@Slf4j
@Component
public class UserClientFallbackFactory implements FallbackFactory<UserClient> {

    @Override
    public UserClient create(Throwable cause) {
        return new UserClient() {
            @Override
            public ResponseEntity<List<DonorDto>> donors(String bloodGroups) {
                log.warn("User service unavailable (donors {}): {}", bloodGroups, Fallbacks.describe(cause));
                return Fallbacks.unavailable();
            }

            /** 404 = the caller has no MediLink profile; anything else = User unavailable (503). */
            @Override
            public ResponseEntity<UserDto> me() {
                if (!Fallbacks.isNotFound(cause)) {
                    log.warn("User service unavailable (current user): {}", Fallbacks.describe(cause));
                }
                return Fallbacks.notFoundOrUnavailable(cause);
            }
        };
    }
}
