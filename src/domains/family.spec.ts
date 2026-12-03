import { PutioValidationError } from "../core/errors.js";
import { Effect } from "effect";
import { describe, expect, it } from "@effect/vitest";

import { expectFailure, jsonResponse, provideSdk } from "../../test/support/sdk-test.js";
import {
  createFamilyInvite,
  joinFamily,
  listFamilyInvites,
  listFamilyMembers,
  removeFamilyMember,
} from "./family.js";

describe("family domain", () => {
  it.effect("covers family endpoints", () =>
    Effect.gen(function* () {
      expect(
        yield* provideSdk(
          listFamilyInvites(),
          () =>
            jsonResponse({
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

      expect(
        yield* provideSdk(
          listFamilyMembers(),
          () =>
            jsonResponse({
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

      expect(
        yield* provideSdk(
          createFamilyInvite(),
          () => jsonResponse({ code: "family-2", status: "OK" }),
          { accessToken: "token-123" },
        ),
      ).toEqual({ code: "family-2" });

      yield* provideSdk(
        removeFamilyMember("sdk user"),
        (request) => {
          expect(request.url).toBe("https://api.put.io/v2/family/sub_account/sdk%20user");

          return jsonResponse({ status: "OK" });
        },
        { accessToken: "token-123" },
      );

      yield* provideSdk(
        joinFamily("family/code"),
        (request) => {
          expect(request.url).toBe("https://api.put.io/v2/family/join/family%2Fcode");

          return jsonResponse({ status: "OK" });
        },
        { accessToken: "token-123" },
      );
    }),
  );

  it.effect("rejects invalid family requests before transport", () =>
    Effect.gen(function* () {
      let requestCount = 0;

      const invalidHandler = () => {
        requestCount += 1;

        return jsonResponse({ status: "OK" });
      };

      const failures = yield* Effect.all([
        Effect.exit(provideSdk(removeFamilyMember(""), invalidHandler)),
        Effect.exit(
          provideSdk(removeFamilyMember(".."), invalidHandler, { accessToken: "token-123" }),
        ),
        Effect.exit(
          provideSdk(removeFamilyMember("."), invalidHandler, { accessToken: "token-123" }),
        ),
        Effect.exit(provideSdk(joinFamily(""), invalidHandler)),
      ]);

      for (const exit of failures) {
        expect(expectFailure<unknown>(exit)).toBeInstanceOf(PutioValidationError);
      }

      expect(requestCount).toBe(0);
    }),
  );
});
