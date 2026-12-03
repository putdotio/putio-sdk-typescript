export type PlaybackState =
  | { readonly kind: "unplayed" }
  | { readonly kind: "started"; readonly position: number }
  | { readonly kind: "played" };

/**
 * Derives a file's played state from its `start_from` and the account's
 * `played_threshold_percent` setting. A `start_from` of 1 marks the file as
 * played; a larger value is a resume position in seconds, reported as played
 * when the threshold is 0. A missing or out-of-range threshold acts as the
 * account default of 90.
 */
export const playbackState = (
  startFrom: number | null | undefined,
  playedThresholdPercent: number | null | undefined,
): PlaybackState => {
  if (startFrom === null || startFrom === undefined || startFrom <= 0) {
    return { kind: "unplayed" };
  }

  if (startFrom === 1 || playedThresholdPercent === 0) {
    return { kind: "played" };
  }

  return { kind: "started", position: startFrom };
};
