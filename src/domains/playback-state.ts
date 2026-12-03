export type PlaybackState =
  | { readonly kind: "unplayed" }
  | { readonly kind: "started"; readonly position: number }
  | { readonly kind: "played" };

/**
 * Derives a file's played state from its `start_from` and the account's
 * `played_threshold_percent` setting. A `start_from` of 1 marks the file as
 * played; a larger value is a resume position in whole seconds, reported as
 * played when the threshold is 0. A non-finite or sub-1 value is unplayed. A missing or out-of-range threshold acts as the
 * account default of 90.
 */
export const playbackState = (
  startFrom: number | null | undefined,
  playedThresholdPercent: number | null | undefined,
): PlaybackState => {
  if (
    startFrom === null ||
    startFrom === undefined ||
    !Number.isFinite(startFrom) ||
    startFrom < 1
  ) {
    return { kind: "unplayed" };
  }

  if (startFrom === 1 || playedThresholdPercent === 0) {
    return { kind: "played" };
  }

  return { kind: "started", position: Math.floor(startFrom) };
};
