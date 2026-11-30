package com.medilink.request.repository;

import com.medilink.request.model.BloodRequest;
import com.medilink.request.model.RequestStatus;
import org.springframework.data.mongodb.repository.MongoRepository;

import java.util.List;

public interface BloodRequestRepository extends MongoRepository<BloodRequest, String> {

    List<BloodRequest> findByStatus(RequestStatus status);

    List<BloodRequest> findBySiteIdOrderByCreatedAtDesc(Long siteId);
}
