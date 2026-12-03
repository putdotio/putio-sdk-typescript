import { PutioValidationError } from "../core/errors.js";
import { Effect } from "effect";
import { describe, expect, it } from "@effect/vitest";

import {
  arrayBufferResponse,
  expectFailure,
  jsonResponse,
  provideSdk,
} from "../../test/support/sdk-test.js";
import { clearEvents, deleteEvent, getEventTorrent, listEvents } from "./events.js";

describe("events domain", () => {
  it.effect("covers event endpoints", () =>
    Effect.gen(function* () {
      expect(
        yield* provideSdk(
          listEvents({
            before: 2,
            per_page: 10,
          }),
          (request) => {
            expect(request.url).toBe("https://api.put.io/v2/events/list?before=2&per_page=10");

            return jsonResponse({
              events: [
                {
                  created_at: "2026-03-17T00:00:00Z",
                  file_id: 7,
                  file_name: "SDK File",
                  file_size: 1,
                  id: 1,
                  sharing_user_name: "friend",
                  type: "file_shared",
                  user_id: 5,
                },
              ],
              has_more: false,
              status: "OK",
            });
          },
          { accessToken: "token-123" },
        ),
      ).toMatchObject({ has_more: false });

      expect(
        yield* provideSdk(deleteEvent(1), () => jsonResponse({ status: "OK" }), {
          accessToken: "token-123",
        }),
      ).toEqual({ status: "OK" });

      expect(
        yield* provideSdk(clearEvents(), () => jsonResponse({ status: "OK" }), {
          accessToken: "token-123",
        }),
      ).toEqual({ status: "OK" });

      expect(
        Array.from(
          yield* provideSdk(
            getEventTorrent(1),
            () => arrayBufferResponse([1, 2, 3], { status: 200 }),
            { accessToken: "token-123" },
          ),
        ),
      ).toEqual([1, 2, 3]);
    }),
  );

  it.effect("rejects invalid event inputs before transport", () =>
    Effect.gen(function* () {
      let requestCount = 0;

      const handler = () => {
        requestCount += 1;

        return jsonResponse({ status: "OK" });
      };

      const failures = yield* Effect.all([
        // @ts-expect-error JavaScript callers can provide null instead of a query object.
        Effect.exit(provideSdk(listEvents(null), handler)),
        Effect.exit(provideSdk(listEvents({ before: 0 }), handler)),
        Effect.exit(provideSdk(listEvents({ per_page: 0 }), handler)),
        Effect.exit(provideSdk(deleteEvent(0), handler)),
        Effect.exit(provideSdk(getEventTorrent(0), handler)),
      ]);

      for (const exit of failures) {
        expect(expectFailure<unknown>(exit)).toBeInstanceOf(PutioValidationError);
      }

      expect(requestCount).toBe(0);
    }),
  );
});
