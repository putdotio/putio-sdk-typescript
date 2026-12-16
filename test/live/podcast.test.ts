import { test } from "vite-plus/test";

import { assert, createLiveTokenClients } from "./support/harness.js";

const { authClient } = createLiveTokenClients();

test("podcast default links cover every feed type", async () => {
  const result = await authClient.podcast.getLinks({ parentId: 0 });

  assert(result.token.length > 0, "expected non-empty podcast token");

  for (const type of ["all", "audio", "video", "mp4"] as const) {
    assert(result.links[type] !== undefined, `expected ${type} podcast link`);
  }
});

test("podcast selected links include the requested types", async () => {
  const result = await authClient.podcast.getLinks({
    parentId: 0,
    types: ["audio", "mp4"],
  });

  assert(result.links.audio !== undefined, "expected audio podcast link");
  assert(result.links.mp4 !== undefined, "expected MP4 podcast link");
});
