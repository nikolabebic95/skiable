import { describe, expect, it } from 'vitest';
import { bandRuns, pointAlong, profileStats, sampleAt, slopeScale } from './profile.ts';

// Schmitten's "14 Trassabfahrt" (OSM way/30472868) from OpenSkiData; OpenSkiMap shows it as
// descent 790 m, average slope 20° (36%), max slope 31° (60%).
const TRASSABFAHRT = {
  r: 24.913,
  h: [
    1730, 1724.3, 1714.8, 1704.9, 1693.7, 1682.6, 1673.9, 1666.2, 1658.7, 1651.2, 1642.6, 1633.8, 1625.5, 1616.8, 1608.1, 1598.3, 1588.5, 1579, 1568.3, 1557.9, 1549.6, 1540.8,
    1531, 1521.8, 1510.6, 1501.7, 1492.1, 1480, 1468.1, 1455.7, 1444.6, 1433.3, 1425.2, 1420.7, 1414.9, 1407.2, 1396, 1382.3, 1370, 1360.8, 1349.8, 1338.4, 1328.8, 1317.6,
    1306.7, 1296.4, 1285.4, 1274.1, 1262.4, 1249.9, 1235.4, 1220.2, 1207.2, 1194.8, 1184.4, 1172.8, 1160.9, 1149.8, 1139.9, 1131.3, 1120.6, 1107.2, 1094.9, 1082.5, 1073, 1061.7,
    1050.6, 1039.4, 1028.3, 1017.5, 1007.8, 1001.2, 997.1, 995, 992.1, 989.8, 985.9, 982.3, 978.4, 974.9, 970.5, 966.5, 963.1, 959.4, 955.5, 951.6, 947.3, 943.5, 940.3,
  ],
};

describe('profileStats', () => {
  it('matches what OpenSkiMap shows for the same run', () => {
    const s = profileStats(TRASSABFAHRT);
    expect(Math.round(s.descent)).toBe(790);
    expect(s.ascent).toBe(0);
    expect(Math.round(s.avgSlope * 100)).toBe(36);
    expect(s.maxSlope).toBeGreaterThan(0.59);
    expect(s.maxSlope).toBeLessThan(0.62);
    expect(s.inclined).toBeGreaterThan(s.length);
  });

  it('counts climbs separately from descent', () => {
    const s = profileStats({ r: 10, h: [100, 90, 95, 80] });
    expect(s.descent).toBe(25);
    expect(s.ascent).toBe(5);
    expect(s.avgSlope).toBeCloseTo(30 / 30);
  });
});

describe('bandRuns', () => {
  it('merges consecutive stretches of the same steepness', () => {
    // 2% flat, 10% easy, 10% easy, 30% intermediate, 50% advanced
    const runs = bandRuns({ r: 10, h: [100, 99.8, 98.8, 97.8, 94.8, 89.8] }, slopeScale(['downhill']));
    expect(runs).toEqual([
      { from: 0, to: 1, band: null },
      { from: 1, to: 3, band: 'easy' },
      { from: 3, to: 4, band: 'intermediate' },
      { from: 4, to: 5, band: 'advanced' },
    ]);
  });

  it('uses the gentler nordic scale for cross-country trails and none for other uses', () => {
    const p = { r: 10, h: [100, 98, 100] };
    expect(bandRuns(p, slopeScale(['nordic'])).map((r) => r.band)).toEqual(['advanced']);
    expect(bandRuns(p, slopeScale(['sled'])).map((r) => r.band)).toEqual([null]);
  });
});

describe('sampleAt', () => {
  it('interpolates the height and gives the slope of the stretch, clamped to the run', () => {
    const p = { r: 10, h: [100, 90, 85] };
    expect(sampleAt(p, 5)).toEqual({ height: 95, slope: 1 });
    expect(sampleAt(p, 15)).toEqual({ height: 87.5, slope: 0.5 });
    expect(sampleAt(p, 99)).toEqual({ height: 85, slope: 0.5 });
  });
});

describe('pointAlong', () => {
  it('walks the line by distance, not by vertex count', () => {
    const line: [number, number][] = [[10, 47], [10, 47.001], [10, 47.003]];
    expect(pointAlong(line, 0)).toEqual([10, 47]);
    const [, lat] = pointAlong(line, 0.5);
    expect(lat).toBeCloseTo(47.0015, 6);
    expect(pointAlong(line, 1)).toEqual([10, 47.003]);
  });
});
