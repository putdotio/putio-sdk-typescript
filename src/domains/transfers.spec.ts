import { Effect } from "effect";
import { PutioOperationError, PutioContractError, PutioValidationError } from "../core/errors.js";
import { describe, expect, expectTypeOf, it } from "@effect/vitest";

import { badCursorFailure } from "../../test/support/domain-fixtures.js";
import {
  arrayBufferResponse,
  expectFailure,
  getFormBody,
  jsonResponse,
  provideSdk,
} from "../../test/support/sdk-test.js";
import {
  addManyTransfers,
  addTransfer,
  addTransferTrackers,
  cancelTransfers,
  cleanTransfers,
  continueTransfers,
  countTransfers,
  getTransfer,
  getTransferInfo,
  getTransferTorrent,
  listTransfers,
  reannounceTransfer,
  removeTransfers,
  retryTransfer,
  stopTransferRecording,
} from "./transfers.js";
import type { TransfersListQuery } from "./transfers.js";

const transfer = {
  availability: null,
  callback_url: null,
  client_ip: null,
  completion_percent: 50,
  created_at: "2026-03-17T00:00:00Z",
  created_torrent: false,
  current_ratio: null,
  download_id: null,
  down_speed: 10,
  downloaded: 100,
  error_message: null,
  estimated_time: null,
  file_id: null,
  finished_at: null,
  hash: null,
  id: 11,
  is_private: false,
  name: "SDK Transfer",
  peers_connected: null,
  peers_getting_from_us: null,
  peers_sending_to_us: null,
  percent_done: 50,
  save_parent_id: 0,
  seconds_seeding: null,
  simulated: false,
  size: 200,
  source: "https://example.com/file",
  started_at: null,
  status: "DOWNLOADING" as const,
  subscription_id: null,
  torrent_link: null,
  tracker: null,
  tracker_message: null,
  type: "URL" as const,
  uploaded: null,
  up_speed: null,
};

describe("transfers domain", () => {
  it.effect("covers transfer endpoints", () =>
    Effect.gen(function* () {
      expect(
        yield* provideSdk(
          listTransfers({
            per_page: 2,
          }),
          (request) => {
            expect(request.url).toBe("https://api.put.io/v2/transfers/list?per_page=2");

            return jsonResponse({
              cursor: "cursor-1",
              status: "OK",
              total: 1,
              transfers: [transfer],
            });
          },
          { accessToken: "token-123" },
        ),
      ).toMatchObject({ total: 1 });

      expect(
        yield* provideSdk(
          continueTransfers("cursor-1", { per_page: 3 }),
          (request) => {
            expect(request.url).toBe("https://api.put.io/v2/transfers/list/continue?per_page=3");
            expect(getFormBody(request).get("cursor")).toBe("cursor-1");

            return jsonResponse({
              cursor: null,
              status: "OK",
              transfers: [transfer],
            });
          },
          { accessToken: "token-123" },
        ),
      ).toMatchObject({ transfers: [expect.objectContaining({ id: 11 })] });

      expect(
        yield* provideSdk(getTransfer(11), () => jsonResponse({ status: "OK", transfer }), {
          accessToken: "token-123",
        }),
      ).toMatchObject({ id: 11 });

      expect(
        Array.from(
          yield* provideSdk(
            getTransferTorrent(11),
            (request) => {
              expect(request.method).toBe("GET");
              expect(request.url).toBe("https://api.put.io/v2/transfers/11/torrent");

              return arrayBufferResponse([0x64, 0x38, 0x3a]);
            },
            { accessToken: "token-123" },
          ),
        ),
      ).toEqual([0x64, 0x38, 0x3a]);

      expect(
        yield* provideSdk(countTransfers(), () => jsonResponse({ count: 3, status: "OK" }), {
          accessToken: "token-123",
        }),
      ).toBe(3);

      expect(
        yield* provideSdk(
          getTransferInfo(["https://example.com/a", "https://example.com/b"]),
          (request) => {
            expect(getFormBody(request).get("urls")).toBe(
              "https://example.com/a\nhttps://example.com/b",
            );

            return jsonResponse({
              disk_avail: 100,
              ret: [
                {
                  file_size: 100,
                  human_size: "100 B",
                  name: "A",
                  type_name: "file",
                  url: "https://example.com/a",
                },
              ],
              status: "OK",
            });
          },
          { accessToken: "token-123" },
        ),
      ).toMatchObject({ disk_avail: 100 });

      expect(
        yield* provideSdk(
          addTransfer({
            callback_url: "https://example.com/callback",
            save_parent_id: 5,
            url: "https://example.com/file",
          }),
          (request) => {
            const body = getFormBody(request);
            expect(body.get("callback_url")).toBe("https://example.com/callback");
            expect(body.get("save_parent_id")).toBe("5");
            expect(body.get("url")).toBe("https://example.com/file");

            return jsonResponse({ status: "OK", transfer });
          },
          { accessToken: "token-123" },
        ),
      ).toMatchObject({ id: 11 });

      expect(
        yield* provideSdk(
          addManyTransfers([
            {
              url: "https://example.com/a",
            },
            {
              save_parent_id: 5,
              url: "https://example.com/b",
            },
          ]),
          (request) => {
            expect(getFormBody(request).get("urls")).toBe(
              JSON.stringify([
                { url: "https://example.com/a" },
                { save_parent_id: 5, url: "https://example.com/b" },
              ]),
            );

            return jsonResponse({
              errors: [],
              status: "OK",
              transfers: [transfer],
            });
          },
          { accessToken: "token-123" },
        ),
      ).toMatchObject({ transfers: [expect.objectContaining({ id: 11 })] });

      expect(
        yield* provideSdk(
          addTransferTrackers({
            trackers: ["udp://tracker.example:80", "https://tracker.example/announce"],
            transferId: 11,
          }),
          (request) => {
            expect(request.url).toBe("https://api.put.io/v2/transfers/add-trackers/11");
            expect(getFormBody(request).get("trackers")).toBe(
              "udp://tracker.example:80,https://tracker.example/announce",
            );

            return jsonResponse({ status: "OK" });
          },
          { accessToken: "token-123" },
        ),
      ).toBeUndefined();

      yield* provideSdk(
        removeTransfers({ ids: [11, 12] }),
        (request) => {
          const body = getFormBody(request);
          expect(request.url).toBe("https://api.put.io/v2/transfers/remove");
          expect(body.get("transfer_ids")).toBe("11,12");
          expect(body.has("remove_filter")).toBe(false);

          return jsonResponse({ status: "OK" });
        },
        { accessToken: "token-123" },
      );

      yield* provideSdk(
        removeTransfers({ filter: "completed" }),
        (request) => {
          const body = getFormBody(request);
          expect(body.get("remove_filter")).toBe("completed");
          expect(body.has("transfer_ids")).toBe(false);

          return jsonResponse({ status: "OK" });
        },
        { accessToken: "token-123" },
      );

      yield* provideSdk(
        removeTransfers({ filter: "all", ids: undefined }),
        (request) => {
          const body = getFormBody(request);
          expect(body.get("remove_filter")).toBe("all");
          expect(body.has("transfer_ids")).toBe(false);

          return jsonResponse({ status: "OK" });
        },
        { accessToken: "token-123" },
      );

      yield* provideSdk(
        cancelTransfers([11, 12]),
        (request) => {
          expect(getFormBody(request).get("transfer_ids")).toBe("11,12");

          return jsonResponse({ status: "OK" });
        },
        { accessToken: "token-123" },
      );

      expect(
        yield* provideSdk(
          cleanTransfers([11]),
          (request) => {
            expect(getFormBody(request).get("transfer_ids")).toBe("11");

            return jsonResponse({ deleted_ids: [11], status: "OK" });
          },
          { accessToken: "token-123" },
        ),
      ).toEqual({ deleted_ids: [11] });

      expect(
        yield* provideSdk(
          retryTransfer(11),
          (request) => {
            expect(getFormBody(request).get("id")).toBe("11");

            return jsonResponse({ status: "OK", transfer });
          },
          { accessToken: "token-123" },
        ),
      ).toMatchObject({ id: 11 });

      yield* provideSdk(
        reannounceTransfer(11),
        (request) => {
          expect(getFormBody(request).get("id")).toBe("11");

          return jsonResponse({ status: "OK" });
        },
        { accessToken: "token-123" },
      );

      yield* provideSdk(
        stopTransferRecording(11),
        (request) => {
          expect(getFormBody(request).get("transfer_id")).toBe("11");

          return jsonResponse({ status: "OK" });
        },
        { accessToken: "token-123" },
      );
    }),
  );

  it.effect("rejects invalid transfer utility inputs before transport", () =>
    Effect.gen(function* () {
      let requestCount = 0;

      const handler = () => {
        requestCount += 1;

        return jsonResponse({ status: "OK" });
      };

      const failures = yield* Effect.all([
        Effect.exit(
          // @ts-expect-error JavaScript callers can provide null instead of a query object.
          provideSdk(listTransfers(null), handler, { accessToken: "token-123" }),
        ),
        Effect.exit(
          provideSdk(listTransfers({ per_page: 0 }), handler, {
            accessToken: "token-123",
          }),
        ),
        Effect.exit(
          provideSdk(listTransfers({ per_page: 1.5 }), handler, {
            accessToken: "token-123",
          }),
        ),
        Effect.exit(provideSdk(continueTransfers(""), handler, { accessToken: "token-123" })),
        Effect.exit(
          // @ts-expect-error JavaScript callers can provide null instead of a query object.
          provideSdk(continueTransfers("cursor", null), handler, {
            accessToken: "token-123",
          }),
        ),
        Effect.exit(
          provideSdk(continueTransfers("cursor", { per_page: 0 }), handler, {
            accessToken: "token-123",
          }),
        ),
        Effect.exit(provideSdk(getTransfer(0), handler, { accessToken: "token-123" })),
        Effect.exit(provideSdk(getTransferTorrent(0), handler, { accessToken: "token-123" })),
        Effect.exit(provideSdk(getTransferInfo([]), handler, { accessToken: "token-123" })),
        Effect.exit(
          provideSdk(getTransferInfo(["https://example.com/a\nhttps://example.com/b"]), handler, {
            accessToken: "token-123",
          }),
        ),
        Effect.exit(provideSdk(addTransfer({ url: "" }), handler, { accessToken: "token-123" })),
        Effect.exit(
          provideSdk(addTransfer({ save_parent_id: -1, url: "https://example.com" }), handler, {
            accessToken: "token-123",
          }),
        ),
        Effect.exit(
          provideSdk(
            // @ts-expect-error JavaScript callers can provide unknown request properties.
            addTransfer({ unexpected: true, url: "https://example.com" }),
            handler,
            { accessToken: "token-123" },
          ),
        ),
        Effect.exit(provideSdk(addManyTransfers([]), handler, { accessToken: "token-123" })),
        Effect.exit(
          provideSdk(addManyTransfers([{ url: "" }]), handler, {
            accessToken: "token-123",
          }),
        ),
        Effect.exit(
          provideSdk(addTransferTrackers({ trackers: [], transferId: 1 }), handler, {
            accessToken: "token-123",
          }),
        ),
        Effect.exit(
          provideSdk(addTransferTrackers({ trackers: ["one,two"], transferId: 1 }), handler, {
            accessToken: "token-123",
          }),
        ),
        Effect.exit(
          provideSdk(
            addTransferTrackers({ trackers: ["udp://tracker example"], transferId: 1 }),
            handler,
            { accessToken: "token-123" },
          ),
        ),
        Effect.exit(provideSdk(cancelTransfers([]), handler, { accessToken: "token-123" })),
        Effect.exit(provideSdk(cancelTransfers([0]), handler, { accessToken: "token-123" })),
        Effect.exit(provideSdk(cleanTransfers([-1]), handler, { accessToken: "token-123" })),
        Effect.exit(
          provideSdk(removeTransfers({ ids: [] }), handler, {
            accessToken: "token-123",
          }),
        ),
        Effect.exit(
          provideSdk(
            // @ts-expect-error JavaScript callers can omit both required selectors.
            removeTransfers({}),
            handler,
            { accessToken: "token-123" },
          ),
        ),
        Effect.exit(
          provideSdk(removeTransfers({ ids: [-1] }), handler, {
            accessToken: "token-123",
          }),
        ),
        Effect.exit(
          provideSdk(
            // @ts-expect-error JavaScript callers can provide both mutually exclusive selectors.
            removeTransfers({ filter: "all", ids: [1] }),
            handler,
            { accessToken: "token-123" },
          ),
        ),
        Effect.exit(
          provideSdk(
            // @ts-expect-error JavaScript callers can provide unsupported filter literals.
            removeTransfers({ filter: "pending" }),
            handler,
            { accessToken: "token-123" },
          ),
        ),
        Effect.exit(provideSdk(retryTransfer(0), handler, { accessToken: "token-123" })),
        Effect.exit(provideSdk(reannounceTransfer(0), handler, { accessToken: "token-123" })),
        Effect.exit(provideSdk(stopTransferRecording(0), handler, { accessToken: "token-123" })),
      ]);

      for (const exit of failures) {
        expect(expectFailure<unknown>(exit)).toBeInstanceOf(PutioValidationError);
      }

      expect(requestCount).toBe(0);
    }),
  );

  it.effect("names a transfer continue failure after the continue operation", () =>
    Effect.gen(function* () {
      const failure = yield* badCursorFailure(continueTransfers("cursor-1"));

      expect(failure).toBeInstanceOf(PutioOperationError);
      expect(failure).toMatchObject({ domain: "transfers", operation: "continue", status: 400 });
    }),
  );

  it.effect("requires the cursor and total a paged transfer list returns", () =>
    Effect.gen(function* () {
      const paged = yield* provideSdk(
        listTransfers({ per_page: 2 }),
        () => jsonResponse({ cursor: null, status: "OK", total: 1, transfers: [transfer] }),
        { accessToken: "token-123" },
      );

      expectTypeOf(paged.total).toEqualTypeOf<number>();
      expectTypeOf(paged.cursor).toEqualTypeOf<string | null>();
      expect(paged.total).toBe(1);

      const unpaged = yield* provideSdk(
        listTransfers(),
        () => jsonResponse({ status: "OK", transfers: [transfer] }),
        { accessToken: "token-123" },
      );

      expectTypeOf(unpaged.total).toEqualTypeOf<number | undefined>();
      expect(unpaged.transfers).toHaveLength(1);

      const widenedQuery: TransfersListQuery = {};

      expectTypeOf(listTransfers(widenedQuery)).toEqualTypeOf(listTransfers());

      for (const [body, field] of [
        [{ status: "OK", total: 1, transfers: [transfer] }, "cursor"],
        [{ cursor: null, status: "OK", transfers: [transfer] }, "total"],
      ] as const) {
        const exit = yield* Effect.exit(
          provideSdk(listTransfers({ per_page: 2 }), () => jsonResponse(body), {
            accessToken: "token-123",
          }),
        );

        expect(expectFailure(exit)).toBeInstanceOf(PutioContractError);
        expect(expectFailure(exit)).toMatchObject({
          missingField: field,
        });
      }
    }),
  );

  it.effect("maps representative operation failures in transfers", () =>
    Effect.gen(function* () {
      const torrentFailure = yield* Effect.exit(
        provideSdk(
          getTransferTorrent(11),
          () =>
            jsonResponse(
              {
                error_message: "Transfer is from a magnet link",
                error_type: "IS_MAGNET",
                status_code: 400,
              },
              { status: 400 },
            ),
          { accessToken: "token-123" },
        ),
      );

      expect(expectFailure(torrentFailure)).toBeInstanceOf(PutioOperationError);
      expect(expectFailure(torrentFailure)).toMatchObject({
        domain: "transfers",
        operation: "getTorrent",
        reason: {
          errorType: "IS_MAGNET",
          kind: "error_type",
        },
        status: 400,
      });

      const addTrackersFailure = yield* Effect.exit(
        provideSdk(
          addTransferTrackers({
            trackers: ["udp://tracker.example:80"],
            transferId: 11,
          }),
          () =>
            jsonResponse(
              {
                error_message: "No trackers were accepted",
                error_type: "NO_TRACKERS",
                status_code: 400,
              },
              { status: 400 },
            ),
          { accessToken: "token-123" },
        ),
      );

      expect(expectFailure(addTrackersFailure)).toBeInstanceOf(PutioOperationError);
      expect(expectFailure(addTrackersFailure)).toMatchObject({
        domain: "transfers",
        operation: "addTrackers",
        reason: {
          errorType: "NO_TRACKERS",
          kind: "error_type",
        },
        status: 400,
      });

      const reannounceFailure = yield* Effect.exit(
        provideSdk(
          reannounceTransfer(11),
          () =>
            jsonResponse(
              {
                error_message: "No such user download",
                error_type: "TRANSFER_NOT_FOUND",
                status_code: 404,
              },
              { status: 404 },
            ),
          { accessToken: "token-123" },
        ),
      );

      expect(expectFailure(reannounceFailure)).toMatchObject({
        domain: "transfers",
        operation: "reannounce",
        reason: {
          errorType: "TRANSFER_NOT_FOUND",
          kind: "error_type",
        },
        status: 404,
      });

      const removeFailure = yield* Effect.exit(
        provideSdk(
          removeTransfers({ ids: [11] }),
          () =>
            jsonResponse(
              {
                error_message: "Transfer cannot be removed",
                status_code: 400,
              },
              { status: 400 },
            ),
          { accessToken: "token-123" },
        ),
      );

      expect(expectFailure(removeFailure)).toBeInstanceOf(PutioOperationError);
      expect(expectFailure(removeFailure)).toMatchObject({
        domain: "transfers",
        operation: "remove",
        status: 400,
      });
    }),
  );
});
