package com.medilink.stock.exception;

import lombok.Getter;

@Getter
public class InsufficientStockException extends RuntimeException {

    private final String itemId;
    private final int available;
    private final int requested;

    public InsufficientStockException(String itemId, int available, int requested) {
        super("Not enough stock on item " + itemId + ": " + available + " available, " + requested + " requested");
        this.itemId = itemId;
        this.available = available;
        this.requested = requested;
    }
}
