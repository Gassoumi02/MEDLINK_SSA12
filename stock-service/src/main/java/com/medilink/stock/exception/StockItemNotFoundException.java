package com.medilink.stock.exception;

public class StockItemNotFoundException extends RuntimeException {

    public StockItemNotFoundException(String itemId) {
        super("Stock item " + itemId + " not found");
    }
}
