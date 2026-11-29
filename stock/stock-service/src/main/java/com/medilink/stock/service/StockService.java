package com.medilink.stock.service;

import com.medilink.stock.dto.DonationStockRequest;
import com.medilink.stock.dto.DonationStockResponse;
import com.medilink.stock.dto.SiteStockResponse;
import com.medilink.stock.dto.StockItemResponse;
import com.medilink.stock.dto.StockMovementResponse;
import com.medilink.stock.dto.SurplusRequest;
import com.medilink.stock.exception.InsufficientStockException;
import com.medilink.stock.exception.StockItemNotFoundException;
import com.medilink.stock.model.BloodGroup;
import com.medilink.stock.model.Site;
import com.medilink.stock.model.StockItem;
import com.medilink.stock.model.StockMovement;
import com.medilink.stock.model.StockType;
import com.medilink.stock.repository.SiteRepository;
import com.medilink.stock.repository.StockItemRepository;
import com.medilink.stock.repository.StockMovementRepository;
import com.medilink.stock.security.AccessGuard;
import lombok.extern.slf4j.Slf4j;
import org.springframework.dao.DataAccessException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionException;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;

import java.time.Instant;
import java.util.Comparator;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Slf4j
@Service
public class StockService {

    /** BLOOD first (by group A+, A-, ...), then medicines by name. */
    static final Comparator<StockItem> DISPLAY_ORDER = Comparator
            .comparing(StockItem::getType)
            .thenComparing(i -> i.getBloodGroup() == null ? Integer.MAX_VALUE : i.getBloodGroup().ordinal())
            .thenComparing(i -> i.getMedicineName() == null ? "" : i.getMedicineName(), String.CASE_INSENSITIVE_ORDER);

    private final SiteRepository siteRepository;
    private final StockItemRepository itemRepository;
    private final StockMovementRepository movementRepository;
    private final AccessGuard accessGuard;
    private final TransactionTemplate tx;

    public StockService(SiteRepository siteRepository, StockItemRepository itemRepository,
                        StockMovementRepository movementRepository, AccessGuard accessGuard,
                        PlatformTransactionManager transactionManager) {
        this.siteRepository = siteRepository;
        this.itemRepository = itemRepository;
        this.movementRepository = movementRepository;
        this.accessGuard = accessGuard;
        this.tx = new TransactionTemplate(transactionManager);
    }

    @Transactional(readOnly = true)
    public SiteStockResponse getSiteStock(Long siteId) {
        String siteName = siteRepository.findById(siteId).map(Site::getSiteName).orElse(null);
        List<StockItemResponse> items = itemRepository.findBySiteSiteId(siteId).stream()
                .sorted(DISPLAY_ORDER).map(StockItemResponse::from).toList();
        return new SiteStockResponse(siteId, siteName, items);
    }

    @Transactional(readOnly = true)
    public StockItemResponse getItem(String itemId) {
        return itemRepository.findById(itemId).map(StockItemResponse::from)
                .orElseThrow(() -> new StockItemNotFoundException(itemId));
    }

    @Transactional(readOnly = true)
    public List<StockMovementResponse> movements(String itemId) {
        if (!itemRepository.existsById(itemId)) {
            throw new StockItemNotFoundException(itemId);
        }
        return movementRepository.findByItemIdNewestFirst(itemId).stream().map(StockMovementResponse::from).toList();
    }

    /**
     * Declares a surplus: the site's item of that blood group / medicine is created or updated,
     * its quantity is set to the declared quantity and it is flagged surplus=true.
     */
    @Transactional
    public StockItemResponse declareSurplus(SurplusRequest r) {
        Site site = siteRepository.findById(r.siteId()).orElseGet(() -> new Site(r.siteId(), null));
        if (r.siteName() != null && !r.siteName().isBlank()) {
            site.setSiteName(r.siteName().trim());
        }
        String medicineName = r.type() == StockType.MEDICINE ? r.medicineName().trim() : null;
        BloodGroup bloodGroup = r.type() == StockType.BLOOD ? r.bloodGroup() : null;

        Optional<StockItem> existing = r.type() == StockType.BLOOD
                ? itemRepository.findBySiteSiteIdAndTypeAndBloodGroup(r.siteId(), StockType.BLOOD, bloodGroup)
                : itemRepository.findBySiteSiteIdAndTypeAndMedicineName(r.siteId(), StockType.MEDICINE, medicineName);

        StockItem item = existing.orElseGet(() -> StockItem.builder()
                .id(UUID.randomUUID().toString()).type(r.type()).bloodGroup(bloodGroup).medicineName(medicineName)
                .unit(r.type() == StockType.BLOOD ? StockItem.DEFAULT_BLOOD_UNIT : StockItem.DEFAULT_MEDICINE_UNIT)
                .build());
        int delta = r.quantity() - item.getQuantity();
        item.setSite(site);
        item.setQuantity(r.quantity());
        item.setSurplus(true);
        if (r.unit() != null && !r.unit().isBlank()) {
            item.setUnit(r.unit().trim());
        }
        if (r.expiresAt() != null) {
            item.setExpiresAt(r.expiresAt());
        }
        item.setUpdatedAt(Instant.now());
        StockItem saved = itemRepository.save(item);
        itemRepository.logMovement(saved.getId(), delta, StockMovement.REASON_SURPLUS);
        log.info("Surplus declared by {}: site {} {} {} -> {}", accessGuard.currentCaller(), r.siteId(), r.type(),
                bloodGroup != null ? bloodGroup : medicineName, r.quantity());
        return StockItemResponse.from(saved);
    }

    /** Surplus items of every site, optionally filtered (bloodGroup implies BLOOD). */
    @Transactional(readOnly = true)
    public List<StockItemResponse> findSurplus(StockType type, BloodGroup bloodGroup) {
        List<StockItem> items;
        if (bloodGroup != null) {
            if (type == StockType.MEDICINE) {
                return List.of();
            }
            items = itemRepository.findBySurplusTrueAndTypeAndBloodGroup(StockType.BLOOD, bloodGroup);
        } else if (type != null) {
            items = itemRepository.findBySurplusTrueAndType(type);
        } else {
            items = itemRepository.findBySurplusTrue();
        }
        return items.stream()
                .sorted(Comparator.comparing((StockItem i) -> i.getSite() == null ? Long.MAX_VALUE : i.getSite().getSiteId())
                        .thenComparing(DISPLAY_ORDER))
                .map(StockItemResponse::from).toList();
    }

    /**
     * Adds a donation to the stock. Idempotent on donationId: Donation retries until it gets a 2xx,
     * so a donation already counted returns the current quantity with duplicate=true.
     * A concurrent duplicate is stopped by the unique constraint and reported the same way.
     */
    public DonationStockResponse recordDonation(DonationStockRequest r) {
        try {
            return tx.execute(status -> {
                Optional<DonationStockResponse> dup = duplicateOf(r.donationId());
                if (dup.isPresent()) {
                    return dup.get();
                }
                Long quantity = itemRepository.addDonation(r.donationId(), r.siteId(), blankToNull(r.siteName()),
                        r.bloodGroup().name(), r.quantity());
                log.info("Donation {} added by {}: site {} {} +{} -> {}", r.donationId(), accessGuard.currentCaller(),
                        r.siteId(), r.bloodGroup(), r.quantity(), quantity);
                return new DonationStockResponse(r.siteId(), r.bloodGroup(), quantity.intValue(), false);
            });
        } catch (DataAccessException | TransactionException e) {
            // Lost the race against the same donationId: the other call counted it.
            log.info("Donation {} write rejected ({}), checking for a concurrent duplicate",
                    r.donationId(), e.getClass().getSimpleName());
            Optional<DonationStockResponse> dup = tx.execute(status -> duplicateOf(r.donationId()));
            if (dup != null && dup.isPresent()) {
                return dup.get();
            }
            throw e;
        }
    }

    private Optional<DonationStockResponse> duplicateOf(String donationId) {
        return itemRepository.findItemIdByDonationId(donationId)
                .flatMap(itemRepository::findById)
                .map(i -> {
                    log.info("Donation {} already counted, ignored", donationId);
                    return new DonationStockResponse(i.getSite() == null ? null : i.getSite().getSiteId(),
                            i.getBloodGroup(), i.getQuantity(), true);
                });
    }

    /** Decrements an item; 409 if not enough is left (nothing is changed then). */
    @Transactional
    public StockItemResponse consume(String itemId, int quantity) {
        StockItem item = itemRepository.findById(itemId).orElseThrow(() -> new StockItemNotFoundException(itemId));
        if (itemRepository.consume(itemId, quantity).isEmpty()) {
            int available = itemRepository.findById(itemId).map(StockItem::getQuantity).orElse(item.getQuantity());
            throw new InsufficientStockException(itemId, available, quantity);
        }
        log.info("Item {} consumed by {}: -{}", itemId, accessGuard.currentCaller(), quantity);
        return itemRepository.findById(itemId).map(StockItemResponse::from)
                .orElseThrow(() -> new StockItemNotFoundException(itemId));
    }

    /**
     * Blood group from a query parameter. An unencoded "+" arrives as a space,
     * so a bare "O" / "O " means "O+".
     */
    public static BloodGroup parseBloodGroup(String raw) {
        if (raw == null || raw.isBlank()) {
            return null;
        }
        return BloodGroup.fromString(raw.replaceAll("(?i)^\\s*(AB|A|B|O)\\s*$", "$1+").trim());
    }

    private static String blankToNull(String s) {
        return s == null || s.isBlank() ? null : s.trim();
    }
}
