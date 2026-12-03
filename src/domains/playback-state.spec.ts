import { describe, expect, expectTypeOf, it } from "vite-plus/test";

import { playbackState } from "../index.js";
import type { PlaybackState } from "../index.js";

describe("playback state", () => {
  it.each<[number | null | undefined, number | null | undefined, PlaybackState]>([
    [undefined, 90, { kind: "unplayed" }],
    [null, 90, { kind: "unplayed" }],
    [0, 90, { kind: "unplayed" }],
    [-5, 90, { kind: "unplayed" }],
    [0, 0, { kind: "unplayed" }],
    [1, 90, { kind: "played" }],
    [1, 0, { kind: "played" }],
    [2, 90, { kind: "started", position: 2 }],
    [600, 50, { kind: "started", position: 600 }],
    [600, 100, { kind: "started", position: 600 }],
    [600, 0, { kind: "played" }],
    [Number.NaN, 90, { kind: "unplayed" }],
    [Number.NaN, 0, { kind: "unplayed" }],
    [Number.POSITIVE_INFINITY, 90, { kind: "unplayed" }],
    [Number.NEGATIVE_INFINITY, 90, { kind: "unplayed" }],
    [0.5, 90, { kind: "unplayed" }],
    [0.5, 0, { kind: "unplayed" }],
    [1.5, 90, { kind: "started", position: 1 }],
    [1.5, 0, { kind: "played" }],
    [600.9, 90, { kind: "started", position: 600 }],
  ])("derives start_from %s with threshold %s", (startFrom, threshold, expected) => {
    expect(playbackState(startFrom, threshold)).toEqual(expected);
  });

  it.each<[number | null | undefined]>([
    [undefined],
    [null],
    [-1],
    [101],
    [0.5],
    [42.5],
    [Number.NaN],
  ])("treats threshold %s as the default 90", (threshold) => {
    expect(playbackState(600, threshold)).toEqual({ kind: "started", position: 600 });
  });

  it("exposes the three-case union", () => {
    expectTypeOf(playbackState(1, 90)).toEqualTypeOf<PlaybackState>();
    expectTypeOf<PlaybackState["kind"]>().toEqualTypeOf<"unplayed" | "started" | "played">();
  });
});
