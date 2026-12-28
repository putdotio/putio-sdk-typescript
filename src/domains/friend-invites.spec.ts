import { Effect } from "effect";
import { describe, expect, it } from "@effect/vitest";

import { jsonRoute, provideSdk } from "../../test/support/sdk-test.js";
import { createFriendInvite, listFriendInvites } from "./friend-invites.js";

describe("friend invites domain", () => {
  it.effect("lists friend invites and the remaining limit", () =>
    Effect.gen(function* () {
      expect(
        yield* provideSdk(
          listFriendInvites(),
          jsonRoute("GET", "/v2/account/friend_invites", {
            invites: [{ code: "friend-1", created_at: "2026-03-17", user: null }],
            remaining_limit: 4,
            status: "OK",
          }),
          { accessToken: "token-123" },
        ),
      ).toEqual({
        invites: [{ code: "friend-1", created_at: "2026-03-17", user: null }],
        remaining_limit: 4,
      });
    }),
  );

  it.effect("returns the new friend invite code", () =>
    Effect.gen(function* () {
      expect(
        yield* provideSdk(
          createFriendInvite(),
          jsonRoute("POST", "/v2/account/create_friend_invitation", {
            code: "friend-2",
            status: "OK",
          }),
          { accessToken: "token-123" },
        ),
      ).toEqual({ code: "friend-2" });
    }),
  );
});
