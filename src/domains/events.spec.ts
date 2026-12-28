import { PutioValidationError } from "../core/errors.js";
import { Effect } from "effect";
import { describe, expect, it } from "@effect/vitest";

import { itSendsOkOnly } from "../../test/support/domain-fixtures.js";
import {
  arrayBufferResponse,
  expectFailure,
  jsonResponse,
  provideSdk,
} from "../../test/support/sdk-test.js";
import { clearEvents, deleteEvent, getEventTorrent, listEvents } from "./events.js";

const expectOk = (result: { readonly status: string }) => expect(result).toEqual({ status: "OK" });

describe("events domain", () => {
  itSendsOkOnly([
    ["POST", "/v2/events/delete/17", deleteEvent(17).pipe(Effect.map(expectOk))],
    ["POST", "/v2/events/delete", clearEvents().pipe(Effect.map(expectOk))],
  ]);

  it.effect("lists shared files before the requested event", () =>
    Effect.gen(function* () {
      const response = yield* provideSdk(
        listEvents({
          before: 2,
          per_page: 10,
        }),
        (request) => {
          expect(request.method).toBe("GET");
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
      );

      expect(response).toEqual({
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
    }),
  );

  it.effect("downloads the torrent for the requested event", () =>
    Effect.gen(function* () {
      const torrent = yield* provideSdk(
        getEventTorrent(1),
        (request) => {
          expect(request.method).toBe("GET");
          expect(request.url).toBe("https://api.put.io/v2/events/1/torrent");

          return arrayBufferResponse([1, 2, 3], { status: 200 });
        },
        { accessToken: "token-123" },
      );

      expect(Array.from(torrent)).toEqual([1, 2, 3]);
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
