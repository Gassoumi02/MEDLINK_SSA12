package com.medilink.stock.validation;

import jakarta.validation.Constraint;
import jakarta.validation.Payload;

import java.lang.annotation.ElementType;
import java.lang.annotation.Retention;
import java.lang.annotation.RetentionPolicy;
import java.lang.annotation.Target;

/** BLOOD needs a bloodGroup, MEDICINE needs a medicineName (the error is reported on that field). */
@Target(ElementType.TYPE)
@Retention(RetentionPolicy.RUNTIME)
@Constraint(validatedBy = StockItemValidator.class)
public @interface ValidStockItem {

    String message() default "Invalid stock item";

    Class<?>[] groups() default {};

    Class<? extends Payload>[] payload() default {};
}
