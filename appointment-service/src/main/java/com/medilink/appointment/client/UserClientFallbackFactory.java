package com.medilink.appointment.client;

import com.medilink.appointment.exception.UserNotFoundException;
import com.medilink.appointment.exception.UserServiceUnavailableException;
import feign.FeignException;
import lombok.extern.slf4j.Slf4j;
import org.springframework.cloud.openfeign.FallbackFactory;
import org.springframework.stereotype.Component;

/**
 * User answered 404 → {@link UserNotFoundException} (no such profile).
 * User down, too slow, erroring or circuit open → {@link UserServiceUnavailableException} (503).
 */
@Slf4j
@Component
public class UserClientFallbackFactory implements FallbackFactory<UserClient> {

    @Override
    public UserClient create(Throwable cause) {
        return new UserClient() {
            @Override
            public UserDto me() {
                throw failure("current user", cause);
            }

            @Override
            public UserDto byId(Long id) {
                throw failure("user " + id, cause);
            }
        };
    }

    private static RuntimeException failure(String what, Throwable cause) {
        if (cause instanceof FeignException fe && fe.status() == 404) {
            return new UserNotFoundException(what + " has no MediLink profile");
        }
        log.warn("User service unavailable ({}): {}", what, cause.toString());
        return new UserServiceUnavailableException();
    }
}
