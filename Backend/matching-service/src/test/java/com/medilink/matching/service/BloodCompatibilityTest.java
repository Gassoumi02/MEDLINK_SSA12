package com.medilink.matching.service;

import com.medilink.matching.model.BloodGroup;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.EnumSource;

import java.util.Arrays;

import static com.medilink.matching.model.BloodGroup.*;
import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class BloodCompatibilityTest {

    @Test
    void oNegReceivesOnlyONeg() {
        assertThat(BloodCompatibility.donorsFor(O_NEG)).containsExactly(O_NEG);
    }

    @Test
    void oPos() {
        assertThat(BloodCompatibility.donorsFor(O_POS)).containsExactlyInAnyOrder(O_POS, O_NEG);
    }

    @Test
    void aNeg() {
        assertThat(BloodCompatibility.donorsFor(A_NEG)).containsExactlyInAnyOrder(A_NEG, O_NEG);
    }

    @Test
    void aPos() {
        assertThat(BloodCompatibility.donorsFor(A_POS)).containsExactlyInAnyOrder(A_POS, A_NEG, O_POS, O_NEG);
    }

    @Test
    void bNeg() {
        assertThat(BloodCompatibility.donorsFor(B_NEG)).containsExactlyInAnyOrder(B_NEG, O_NEG);
    }

    @Test
    void bPos() {
        assertThat(BloodCompatibility.donorsFor(B_POS)).containsExactlyInAnyOrder(B_POS, B_NEG, O_POS, O_NEG);
    }

    @Test
    void abNeg() {
        assertThat(BloodCompatibility.donorsFor(AB_NEG)).containsExactlyInAnyOrder(AB_NEG, A_NEG, B_NEG, O_NEG);
    }

    @Test
    void abPosReceivesFromAll8() {
        assertThat(BloodCompatibility.donorsFor(AB_POS)).containsExactlyInAnyOrder(BloodGroup.values());
    }

    @ParameterizedTest
    @EnumSource(BloodGroup.class)
    void oNegIsUniversalDonorAndEveryoneReceivesOwnGroup(BloodGroup recipient) {
        assertThat(BloodCompatibility.canDonate(O_NEG, recipient)).isTrue();
        assertThat(BloodCompatibility.canDonate(recipient, recipient)).isTrue();
        assertThat(BloodCompatibility.canDonate(recipient, AB_POS)).isTrue();
    }

    @ParameterizedTest
    @EnumSource(BloodGroup.class)
    void rhNegativeRecipientNeverGetsRhPositive(BloodGroup recipient) {
        if (recipient.getLabel().endsWith("-")) {
            assertThat(BloodCompatibility.donorsFor(recipient)).allMatch(g -> g.getLabel().endsWith("-"));
        }
    }

    @Test
    void incompatiblePairs() {
        assertThat(BloodCompatibility.canDonate(A_POS, B_POS)).isFalse();
        assertThat(BloodCompatibility.canDonate(AB_NEG, A_NEG)).isFalse();
        assertThat(BloodCompatibility.canDonate(O_POS, O_NEG)).isFalse();
        assertThat(BloodCompatibility.canDonate(null, AB_POS)).isFalse();
    }

    @Test
    void nullRecipientIsRejected() {
        assertThatThrownBy(() -> BloodCompatibility.donorsFor(null)).isInstanceOf(IllegalArgumentException.class);
    }

    @Test
    void labelsParseLeniently() {
        assertThat(BloodGroup.fromString("O-")).isEqualTo(O_NEG);
        assertThat(BloodGroup.fromString("ab_pos")).isEqualTo(AB_POS);
        assertThat(Arrays.stream(BloodGroup.values()).map(BloodGroup::getLabel))
                .containsExactly("A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-");
        assertThatThrownBy(() -> BloodGroup.fromString("Z+")).isInstanceOf(IllegalArgumentException.class);
    }
}
