package com.medilink.stock.controller;

import com.medilink.stock.dto.ConsumeRequest;
import com.medilink.stock.dto.DonationStockRequest;
import com.medilink.stock.dto.DonationStockResponse;
import com.medilink.stock.dto.SiteStockResponse;
import com.medilink.stock.dto.StockItemResponse;
import com.medilink.stock.dto.StockMovementResponse;
import com.medilink.stock.dto.SurplusRequest;
import com.medilink.stock.model.StockType;
import com.medilink.stock.service.StockService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@Tag(name = "Stock", description = "Blood and medicine stocks")
@RestController
@RequestMapping("/api/stocks")
@RequiredArgsConstructor
public class StockController {

    private final StockService service;

    @Operation(summary = "Stock of a site (hospital dashboard)",
            description = "Always 200: an unknown site has siteName null and no items.")
    @GetMapping("/site/{siteId}")
    public SiteStockResponse siteStock(@PathVariable Long siteId) {
        return service.getSiteStock(siteId);
    }

    @Operation(summary = "Declare a stock surplus (hospital, pharmacy, admin)",
            description = "Creates or updates the site's item of that blood group / medicine: "
                    + "quantity is set to the declared quantity and surplus=true.")
    @ApiResponse(responseCode = "201", description = "Item created or updated")
    @ApiResponse(responseCode = "400", description = "BLOOD without bloodGroup, MEDICINE without medicineName, quantity < 1")
    @PostMapping("/surplus")
    @ResponseStatus(HttpStatus.CREATED)
    public StockItemResponse declareSurplus(@Valid @RequestBody SurplusRequest request) {
        return service.declareSurplus(request);
    }

    @Operation(summary = "Surplus items of all sites, to redistribute")
    @GetMapping("/surplus")
    public List<StockItemResponse> surplus(
            @RequestParam(required = false) StockType type,
            @Parameter(description = "e.g. O- (encode + as %2B)") @RequestParam(required = false) String bloodGroup) {
        return service.findSurplus(type, StockService.parseBloodGroup(bloodGroup));
    }

    @Operation(summary = "Add a blood donation to the stock (called by Donation)",
            description = "Idempotent on donationId: a donation already counted returns 200 with duplicate=true "
                    + "and the stock is not changed. A new donation returns 201.")
    @ApiResponse(responseCode = "201", description = "Donation counted")
    @ApiResponse(responseCode = "200", description = "Already counted (duplicate=true)")
    @PostMapping("/blood/donations")
    public ResponseEntity<DonationStockResponse> addDonation(@Valid @RequestBody DonationStockRequest request) {
        DonationStockResponse result = service.recordDonation(request);
        return ResponseEntity.status(result.duplicate() ? HttpStatus.OK : HttpStatus.CREATED).body(result);
    }

    @Operation(summary = "Get one stock item")
    @ApiResponse(responseCode = "404", description = "Unknown item")
    @GetMapping("/items/{itemId}")
    public StockItemResponse item(@PathVariable String itemId) {
        return service.getItem(itemId);
    }

    @Operation(summary = "History of a stock item (donations, consumptions, surplus declarations), newest first")
    @GetMapping("/items/{itemId}/movements")
    public List<StockMovementResponse> movements(@PathVariable String itemId) {
        return service.movements(itemId);
    }

    @Operation(summary = "Consume stock (hospital, pharmacy, admin)")
    @ApiResponse(responseCode = "404", description = "Unknown item")
    @ApiResponse(responseCode = "409", description = "Not enough stock (nothing is changed)")
    @PatchMapping("/items/{itemId}/consume")
    public StockItemResponse consume(@PathVariable String itemId, @Valid @RequestBody ConsumeRequest request) {
        return service.consume(itemId, request.quantity());
    }
}
