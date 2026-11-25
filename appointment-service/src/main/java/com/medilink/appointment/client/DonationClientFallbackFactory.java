package com.medilink.appointment.client;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.medilink.appointment.exception.DonationRejectedException;
import com.medilink.appointment.exception.DonationUnavailableException;
import feign.FeignException;
import lombok.extern.slf4j.Slf4j;
import org.springframework.cloud.openfeign.FallbackFactory;
import org.springframework.stereotype.Component;

import java.util.List;

/**
 * record: Donation answered 4xx (409 "Donor 6 is not eligible until ...", 400 invalid data)
 * → {@link DonationRejectedException} carrying the "detail" of Donation's ProblemDetail.
 * Donation down, too slow, 5xx or circuit open → {@link DonationUnavailableException}
 * (if it was only slow, the donation may still have been recorded).
 * byDonor: any failure → {@link DonationUnavailableException}.
 */
@Slf4j
@Component
public class DonationClientFallbackFactory implements FallbackFactory<DonationClient> {

    private static final ObjectMapper JSON = new ObjectMapper();

    @Override
    public DonationClient create(Throwable cause) {
        return new DonationClient() {
            @Override
            public DonationDto record(NewDonation donation) {
                if (cause instanceof FeignException fe && fe.status() >= 400 && fe.status() < 500) {
                    String reason = detail(fe);
                    log.info("Donation refused for donor {} / appointment {}: {}", donation.donorId(),
                            donation.appointmentId(), reason);
                    throw new DonationRejectedException(reason);
                }
                log.warn("Donation service unavailable (donor {} / appointment {}): {}", donation.donorId(),
                        donation.appointmentId(), cause.toString());
                throw new DonationUnavailableException();
            }

            @Override
            public List<DonationDto> byDonor(Long donorId) {
                log.warn("Donation service unavailable (history of donor {}): {}", donorId, cause.toString());
                throw new DonationUnavailableException();
            }
        };
    }

    /** "detail" of the ProblemDetail Donation answered, else a generic text with the status. */
    static String detail(FeignException fe) {
        try {
            String body = fe.contentUTF8();
            if (body != null && !body.isBlank()) {
                JsonNode detail = JSON.readTree(body).get("detail");
                if (detail != null && detail.isTextual() && !detail.asText().isBlank()) {
                    return detail.asText();
                }
            }
        } catch (Exception ignored) {
            // not JSON: fall through
        }
        return "Donation service refused the donation (HTTP " + fe.status() + ")";
    }
}
