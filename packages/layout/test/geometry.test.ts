import { expect, test } from "vitest";
import {
  centredRect,
  pointSegmentDistance,
  rectHitsCircle,
  rectsOverlap,
  segmentsIntersect,
} from "../src/geometry.js";

test("rectsOverlap needs more than the margin in both axes", () => {
  const a = centredRect(0, 0, 10, 10);
  expect(rectsOverlap(a, centredRect(9, 0, 10, 10))).toBe(true);
  expect(rectsOverlap(a, centredRect(9, 0, 10, 10), 2)).toBe(false);
  expect(rectsOverlap(a, centredRect(0, 20, 10, 10))).toBe(false);
});

test("rectHitsCircle measures from the nearest point of the rectangle", () => {
  const r = centredRect(0, 0, 10, 10);
  expect(rectHitsCircle(r, 0, 0, 1)).toBe(true);
  expect(rectHitsCircle(r, 8, 0, 4)).toBe(true);
  expect(rectHitsCircle(r, 9, 0, 4)).toBe(false);
  expect(rectHitsCircle(r, 8, 8, 4)).toBe(false);
});

test("segmentsIntersect: crossing, apart, touching, collinear", () => {
  expect(segmentsIntersect([0, 0], [10, 10], [0, 10], [10, 0])).toBe(true);
  expect(segmentsIntersect([0, 0], [10, 0], [0, 5], [10, 5])).toBe(false);
  expect(segmentsIntersect([0, 0], [10, 0], [5, 0], [5, 5])).toBe(true);
  expect(segmentsIntersect([0, 0], [10, 0], [5, 0], [15, 0])).toBe(true);
  expect(segmentsIntersect([0, 0], [4, 0], [5, 0], [9, 0])).toBe(false);
});

test("pointSegmentDistance clamps to the segment", () => {
  expect(pointSegmentDistance([5, 3], [0, 0], [10, 0])).toBe(3);
  expect(pointSegmentDistance([13, 4], [0, 0], [10, 0])).toBe(5);
  expect(pointSegmentDistance([3, 4], [0, 0], [0, 0])).toBe(5);
});
