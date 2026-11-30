package com.medilink.request.config;

import com.medilink.request.model.BloodGroup;
import com.medilink.request.model.BloodRequest;
import com.medilink.request.model.RequestStatus;
import com.medilink.request.model.Urgency;
import com.medilink.request.repository.BloodRequestRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Component;

import java.time.Clock;
import java.time.Instant;
import java.util.List;

/**
 * Demo data for the MediLink scenario (urgent O- need at Hôpital Charles Nicolle, Tunis).
 * Runs only when the collection is empty. Site ids / positions match the User service demo data.
 */
@Slf4j
@Component
@RequiredArgsConstructor
@ConditionalOnProperty(name = "medilink.demo-data.enabled", havingValue = "true", matchIfMissing = true)
public class DataInitializer implements ApplicationRunner {

    public static final String DEMO_O_NEG_ID = "demo-o-neg-charles-nicolle";
    public static final String DEMO_A_POS_ID = "demo-a-pos-abderrahmen-mami";

    private final BloodRequestRepository repository;
    private final Clock clock;

    @Override
    public void run(ApplicationArguments args) {
        if (repository.count() > 0) {
            log.info("Blood requests already present, demo data skipped");
            return;
        }
        Instant now = clock.instant();
        List<BloodRequest> requests = List.of(
                BloodRequest.builder().id(DEMO_O_NEG_ID).siteId(2L).siteName("Hôpital Charles Nicolle")
                        .latitude(36.8024).longitude(10.1625).bloodGroup(BloodGroup.O_NEG).quantity(4)
                        .urgency(Urgency.CRITICAL).status(RequestStatus.OPEN)
                        .notes("Hémorragie post-partum, besoin immédiat de 4 poches O-")
                        .createdAt(now).updatedAt(now).build(),
                BloodRequest.builder().id(DEMO_A_POS_ID).siteId(3L).siteName("Hôpital Abderrahmen Mami")
                        .latitude(36.8625).longitude(10.1956).bloodGroup(BloodGroup.A_POS).quantity(2)
                        .urgency(Urgency.NORMAL).status(RequestStatus.OPEN)
                        .notes("Réapprovisionnement du stock A+")
                        .createdAt(now).updatedAt(now).build()
        );
        repository.saveAll(requests);
        log.info("Demo data loaded: {} blood requests", requests.size());
    }
}
