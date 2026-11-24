package com.medilink.matching.service;

import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.within;

class GeoDistanceTest {

    // Demo positions (user-service DataInitializer)
    static final double TUNIS_LAT = 36.8065, TUNIS_LON = 10.1815;
    static final double SOUSSE_LAT = 35.8256, SOUSSE_LON = 10.6084;

    @Test
    void tunisToSousseIsAbout120Km() {
        double km = GeoDistance.haversineKm(TUNIS_LAT, TUNIS_LON, SOUSSE_LAT, SOUSSE_LON);
        assertThat(km).isBetween(115.0, 125.0);
    }

    @Test
    void symmetricAndZeroOnSamePoint() {
        double there = GeoDistance.haversineKm(TUNIS_LAT, TUNIS_LON, SOUSSE_LAT, SOUSSE_LON);
        double back = GeoDistance.haversineKm(SOUSSE_LAT, SOUSSE_LON, TUNIS_LAT, TUNIS_LON);
        assertThat(there).isCloseTo(back, within(1e-9));
        assertThat(GeoDistance.haversineKm(TUNIS_LAT, TUNIS_LON, TUNIS_LAT, TUNIS_LON)).isZero();
    }

    @Test
    void charlesNicolleToAmiraIsUnder2Km() {
        double km = GeoDistance.haversineKm(36.8024, 10.1625, TUNIS_LAT, TUNIS_LON);
        assertThat(km).isBetween(1.5, 2.0);
    }

    @Test
    void oneDegreeOfLatitudeIsAbout111Km() {
        assertThat(GeoDistance.haversineKm(0, 0, 1, 0)).isCloseTo(111.2, within(0.1));
    }

    @Test
    void roundsToTwoDecimals() {
        assertThat(GeoDistance.round2(1.75494)).isEqualTo(1.75);
        assertThat(GeoDistance.round2(115.555)).isEqualTo(115.56);
    }
}
