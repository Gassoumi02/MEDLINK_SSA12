package com.medilink.matching.service;

import com.medilink.matching.model.BloodGroup;

import java.util.EnumMap;
import java.util.List;
import java.util.Map;

import static com.medilink.matching.model.BloodGroup.*;

/**
 * Full ABO/Rh red cell compatibility: recipient group to the donor groups it can receive from.
 * O- is the universal donor, AB+ the universal recipient.
 */
public final class BloodCompatibility {

    private static final Map<BloodGroup, List<BloodGroup>> DONORS_FOR = new EnumMap<>(BloodGroup.class);

    static {
        DONORS_FOR.put(O_NEG, List.of(O_NEG));
        DONORS_FOR.put(O_POS, List.of(O_POS, O_NEG));
        DONORS_FOR.put(A_NEG, List.of(A_NEG, O_NEG));
        DONORS_FOR.put(A_POS, List.of(A_POS, A_NEG, O_POS, O_NEG));
        DONORS_FOR.put(B_NEG, List.of(B_NEG, O_NEG));
        DONORS_FOR.put(B_POS, List.of(B_POS, B_NEG, O_POS, O_NEG));
        DONORS_FOR.put(AB_NEG, List.of(AB_NEG, A_NEG, B_NEG, O_NEG));
        DONORS_FOR.put(AB_POS, List.of(AB_POS, AB_NEG, A_POS, A_NEG, B_POS, B_NEG, O_POS, O_NEG));
    }

    private BloodCompatibility() {
    }

    /** Donor groups a recipient of {@code recipient} can receive from. */
    public static List<BloodGroup> donorsFor(BloodGroup recipient) {
        if (recipient == null) {
            throw new IllegalArgumentException("Recipient blood group is required");
        }
        return DONORS_FOR.get(recipient);
    }

    public static boolean canDonate(BloodGroup donor, BloodGroup recipient) {
        return donor != null && donorsFor(recipient).contains(donor);
    }
}
