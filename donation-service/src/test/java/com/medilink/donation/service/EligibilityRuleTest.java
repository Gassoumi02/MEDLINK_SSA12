package com.medilink.donation.service;

import org.junit.jupiter.api.Test;

import java.time.LocalDate;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class EligibilityRuleTest {

    private final EligibilityRule rule = new EligibilityRule(56);
    private final LocalDate last = LocalDate.of(2026, 6, 1);

    @Test
    void day55IsNotEligible() {
        assertThat(rule.isEligible(last, last.plusDays(55))).isFalse();
    }

    @Test
    void day56IsEligible() {
        assertThat(rule.isEligible(last, last.plusDays(56))).isTrue();
        assertThat(rule.nextEligibleDate(last)).isEqualTo(LocalDate.of(2026, 7, 27));
    }

    @Test
    void neverDonatedIsEligible() {
        assertThat(rule.isEligible(null, last)).isTrue();
    }

    @Test
    void tooCloseWorksInBothDirections() {
        assertThat(rule.tooClose(last, last.plusDays(55))).isTrue();
        assertThat(rule.tooClose(last.plusDays(55), last)).isTrue();
        assertThat(rule.tooClose(last, last.plusDays(56))).isFalse();
        assertThat(rule.tooClose(last, last.minusDays(56))).isFalse();
    }

    @Test
    void windowIsConfigurable() {
        EligibilityRule ninety = new EligibilityRule(90);
        assertThat(ninety.isEligible(last, last.plusDays(89))).isFalse();
        assertThat(ninety.isEligible(last, last.plusDays(90))).isTrue();
        assertThatThrownBy(() -> new EligibilityRule(-1)).isInstanceOf(IllegalArgumentException.class);
    }
}
