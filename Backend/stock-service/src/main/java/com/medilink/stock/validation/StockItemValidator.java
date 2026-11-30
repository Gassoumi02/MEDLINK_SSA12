package com.medilink.stock.validation;

import com.medilink.stock.dto.SurplusRequest;
import com.medilink.stock.model.StockType;
import jakarta.validation.ConstraintValidator;
import jakarta.validation.ConstraintValidatorContext;

public class StockItemValidator implements ConstraintValidator<ValidStockItem, SurplusRequest> {

    @Override
    public boolean isValid(SurplusRequest r, ConstraintValidatorContext ctx) {
        if (r == null || r.type() == null) {
            return true; // @NotNull on type reports it
        }
        if (r.type() == StockType.BLOOD && r.bloodGroup() == null) {
            return fail(ctx, "bloodGroup", "is required for a BLOOD item");
        }
        if (r.type() == StockType.MEDICINE && (r.medicineName() == null || r.medicineName().isBlank())) {
            return fail(ctx, "medicineName", "is required for a MEDICINE item");
        }
        return true;
    }

    private static boolean fail(ConstraintValidatorContext ctx, String field, String message) {
        ctx.disableDefaultConstraintViolation();
        ctx.buildConstraintViolationWithTemplate(message).addPropertyNode(field).addConstraintViolation();
        return false;
    }
}
