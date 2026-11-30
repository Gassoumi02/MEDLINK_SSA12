package com.medilink.stock.model;

import com.medilink.stock.service.StockService;
import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class BloodGroupTest {

    @Test
    void labelsAndLenientParsing() {
        assertThat(BloodGroup.O_NEG.getLabel()).isEqualTo("O-");
        assertThat(BloodGroup.fromString("AB+")).isEqualTo(BloodGroup.AB_POS);
        assertThat(BloodGroup.fromString("o_neg")).isEqualTo(BloodGroup.O_NEG);
        assertThat(BloodGroup.fromString("ONEG")).isEqualTo(BloodGroup.O_NEG);
        assertThat(BloodGroup.fromString(" ")).isNull();
        assertThatThrownBy(() -> BloodGroup.fromString("Z+")).isInstanceOf(IllegalArgumentException.class);
    }

    @Test
    void queryParamWithUnencodedPlus() {
        assertThat(StockService.parseBloodGroup("O ")).isEqualTo(BloodGroup.O_POS);
        assertThat(StockService.parseBloodGroup("AB")).isEqualTo(BloodGroup.AB_POS);
        assertThat(StockService.parseBloodGroup("O-")).isEqualTo(BloodGroup.O_NEG);
        assertThat(StockService.parseBloodGroup(null)).isNull();
    }
}
