import { Effect } from "effect";
import { describe, expect, it } from "@effect/vitest";

import {
  jsonRoute,
  expectInvalidInputs,
  jsonResponse,
  provideSdk,
} from "../../test/support/sdk-test.js";
import {
  createFamilyInvite,
  joinFamily,
  listFamilyInvites,
  listFamilyMembers,
  removeFamilyMember,
} from "./family.js";

describe("family domain", () => {
  it.effect("lists family invites and remaining capacity", () =>
    Effect.gen(function* () {
      expect(
        yield* provideSdk(
          listFamilyInvites(),
          jsonRoute("GET", "/v2/family/invites", {
            invites: [{ code: "family-1", created_at: "2026-03-17", user_id: null }],
            limit: 3,
            remaining_limit: 2,
            status: "OK",
          }),
          { accessToken: "token-123" },
        ),
      ).toEqual({
        invites: [{ code: "family-1", created_at: "2026-03-17", user_id: null }],
        limit: 3,
        remaining_limit: 2,
      });
    }),
  );

  it.effect("lists family members", () =>
    Effect.gen(function* () {
      expect(
        yield* provideSdk(
          listFamilyMembers(),
          jsonRoute("GET", "/v2/family/members", {
            members: [
              {
                avatar_url: "https://put.io/avatar.png",
                created_at: "2026-03-17",
                disk_used: "12",
                id: 7,
                is_owner: true,
                name: "Owner",
              },
            ],
            status: "OK",
          }),
          { accessToken: "token-123" },
        ),
      ).toHaveLength(1);
    }),
  );

  it.effect("returns the new family invite code", () =>
    Effect.gen(function* () {
      expect(
        yield* provideSdk(
          createFamilyInvite(),
          jsonRoute("POST", "/v2/family/sub_account", { code: "family-2", status: "OK" }),
          { accessToken: "token-123" },
        ),
      ).toEqual({ code: "family-2" });
    }),
  );

  it.effect("encodes the member name when removing a family member", () =>
    provideSdk(
      removeFamilyMember("sdk user"),
      (request) => {
        expect(request.method).toBe("DELETE");
        expect(request.url).toBe("https://api.put.io/v2/family/sub_account/sdk%20user");

        return jsonResponse({ status: "OK" });
      },
      { accessToken: "token-123" },
    ),
  );

  it.effect("encodes the invite code when joining a family", () =>
    provideSdk(
      joinFamily("family/code"),
      (request) => {
        expect(request.method).toBe("POST");
        expect(request.url).toBe("https://api.put.io/v2/family/join/family%2Fcode");

        return jsonResponse({ status: "OK" });
      },
      { accessToken: "token-123" },
    ),
  );

  it.effect("rejects invalid family requests before transport", () =>
    Effect.gen(function* () {
      yield* expectInvalidInputs([removeFamilyMember("")]);

      yield* expectInvalidInputs([removeFamilyMember(".."), removeFamilyMember(".")], {
        accessToken: "token-123",
      });

      yield* expectInvalidInputs([joinFamily("")]);
    }),
  );
});
