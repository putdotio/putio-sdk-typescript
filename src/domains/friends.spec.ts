import { PutioValidationError } from "../core/errors.js";
import { Effect } from "effect";
import { describe, expect, it } from "@effect/vitest";

import { sharedFile } from "../../test/support/domain-fixtures.js";
import { expectFailure, jsonResponse, provideSdk } from "../../test/support/sdk-test.js";
import {
  approveFriendRequest,
  countWaitingRequests,
  denyFriendRequest,
  getFriendSharedFolder,
  listFriends,
  listSentRequests,
  listWaitingRequests,
  removeFriend,
  searchFriends,
  sendFriendRequest,
} from "./friends.js";

describe("friends domain", () => {
  it.effect("covers friends endpoints", () =>
    Effect.gen(function* () {
      expect(
        yield* provideSdk(
          listFriends(),
          () =>
            jsonResponse({
              friends: [
                {
                  avatar_url: "https://put.io/avatar.png",
                  has_received_files: true,
                  has_shared_files: false,
                  id: 1,
                  name: "Friend",
                },
              ],
              status: "OK",
              total: 1,
            }),
          { accessToken: "token-123" },
        ),
      ).toEqual({
        friends: [
          {
            avatar_url: "https://put.io/avatar.png",
            has_received_files: true,
            has_shared_files: false,
            id: 1,
            name: "Friend",
          },
        ],
        total: 1,
      });

      expect(
        yield* provideSdk(
          searchFriends("sdk user"),
          (request) => {
            expect(request.url).toBe("https://api.put.io/v2/friends/user-search/sdk%20user");

            return jsonResponse({
              status: "OK",
              users: [
                {
                  avatar_url: "https://put.io/avatar.png",
                  id: 2,
                  invited: false,
                  name: "Search Result",
                },
              ],
            });
          },
          { accessToken: "token-123" },
        ),
      ).toHaveLength(1);

      expect(
        yield* provideSdk(
          listWaitingRequests(),
          () =>
            jsonResponse({
              friends: [{ avatar_url: "https://put.io/avatar.png", id: 3, name: "Waiting" }],
              status: "OK",
            }),
          { accessToken: "token-123" },
        ),
      ).toHaveLength(1);

      expect(
        yield* provideSdk(countWaitingRequests(), () => jsonResponse({ count: 2, status: "OK" }), {
          accessToken: "token-123",
        }),
      ).toBe(2);

      expect(
        yield* provideSdk(
          listSentRequests(),
          () =>
            jsonResponse({
              friends: [{ avatar_url: "https://put.io/avatar.png", id: 4, name: "Sent" }],
              status: "OK",
            }),
          { accessToken: "token-123" },
        ),
      ).toHaveLength(1);

      expect(
        yield* provideSdk(sendFriendRequest("sdk user"), () => jsonResponse({ status: "OK" }), {
          accessToken: "token-123",
        }),
      ).toEqual({ status: "OK" });

      expect(
        yield* provideSdk(removeFriend("sdk user"), () => jsonResponse({ status: "OK" }), {
          accessToken: "token-123",
        }),
      ).toEqual({ status: "OK" });

      expect(
        yield* provideSdk(approveFriendRequest("sdk user"), () => jsonResponse({ status: "OK" }), {
          accessToken: "token-123",
        }),
      ).toEqual({ status: "OK" });

      expect(
        yield* provideSdk(denyFriendRequest("sdk user"), () => jsonResponse({ status: "OK" }), {
          accessToken: "token-123",
        }),
      ).toEqual({ status: "OK" });

      expect(
        yield* provideSdk(
          getFriendSharedFolder("sdk user"),
          () => jsonResponse({ file: sharedFile, status: "OK" }),
          { accessToken: "token-123" },
        ),
      ).toMatchObject({ id: 7 });
    }),
  );

  it.effect("rejects invalid friends requests before transport", () =>
    Effect.gen(function* () {
      let requestCount = 0;

      const invalidHandler = () => {
        requestCount += 1;

        return jsonResponse({ status: "OK" });
      };

      const failures = yield* Effect.all([
        Effect.exit(provideSdk(searchFriends(""), invalidHandler)),
        Effect.exit(provideSdk(sendFriendRequest(""), invalidHandler)),
        Effect.exit(provideSdk(removeFriend(""), invalidHandler)),
        Effect.exit(provideSdk(approveFriendRequest(""), invalidHandler)),
        Effect.exit(provideSdk(denyFriendRequest(""), invalidHandler)),
        Effect.exit(provideSdk(getFriendSharedFolder(""), invalidHandler)),
        Effect.exit(
          provideSdk(
            // @ts-expect-error JavaScript callers can supply non-string usernames.
            searchFriends(null),
            invalidHandler,
          ),
        ),
      ]);

      for (const exit of failures) {
        expect(expectFailure<unknown>(exit)).toBeInstanceOf(PutioValidationError);
      }

      expect(requestCount).toBe(0);
    }),
  );
});
