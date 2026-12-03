import { Effect } from "effect";
import { PutioValidationError } from "../core/errors.js";
import { describe, expect, it } from "@effect/vitest";

import {
  expectFailure,
  getFormBody,
  jsonResponse,
  provideSdk,
} from "../../test/support/sdk-test.js";
import { itSendsOkOnly } from "../../test/support/domain-fixtures.js";
import { cancelZip, createZip, getZip, listZips } from "./zips.js";

describe("zips domain", () => {
  itSendsOkOnly([["GET", "/v2/zips/9/cancel", cancelZip(9)]]);

  it.effect("covers zip endpoints", () =>
    Effect.gen(function* () {
      expect(
        yield* provideSdk(
          listZips(),
          () =>
            jsonResponse({
              status: "OK",
              zips: [{ created_at: "2026-03-17", id: 1 }],
            }),
          { accessToken: "token-123" },
        ),
      ).toHaveLength(1);

      expect(
        yield* provideSdk(
          createZip({
            cursor: "cursor-1",
            exclude_ids: [2],
            file_ids: [1],
          }),
          (request) => {
            const body = getFormBody(request);
            expect(body.get("cursor")).toBe("cursor-1");
            expect(body.get("exclude_ids")).toBe("2");
            expect(body.get("file_ids")).toBe("1");

            return jsonResponse({ status: "OK", zip_id: 9 });
          },
          { accessToken: "token-123" },
        ),
      ).toBe(9);

      expect(
        yield* provideSdk(
          getZip(9),
          () =>
            jsonResponse({
              id: 9,
              missing_files: [],
              size: 100,
              status: "OK",
              url: "https://download.put.io/zip",
              zip_status: "DONE",
            }),
          { accessToken: "token-123" },
        ),
      ).toMatchObject({ zip_status: "DONE" });

      expect(
        yield* provideSdk(
          getZip(9),
          () =>
            jsonResponse({
              id: 9,
              missing_files: [{ id: 10, missing: true, name: "missing.zip" }],
              size: 100,
              status: "OK",
              url: "https://download.put.io/zip",
              zip_status: "DONE",
            }),
          { accessToken: "token-123" },
        ),
      ).toMatchObject({ missing_files: [{ missing: true }] });
    }),
  );

  it.effect("rejects invalid zip inputs before transport", () =>
    Effect.gen(function* () {
      let requestCount = 0;

      const handler = () => {
        requestCount += 1;

        return jsonResponse({ status: "OK" });
      };

      const failures = yield* Effect.all([
        // @ts-expect-error JavaScript callers can provide null instead of a request object.
        Effect.exit(provideSdk(createZip(null), handler)),
        // @ts-expect-error A zip needs a cursor or file IDs.
        Effect.exit(provideSdk(createZip({}), handler)),
        // @ts-expect-error Excluded IDs alone select nothing.
        Effect.exit(provideSdk(createZip({ exclude_ids: [7] }), handler)),
        Effect.exit(provideSdk(createZip({ cursor: "" }), handler)),
        Effect.exit(provideSdk(createZip({ file_ids: [] }), handler)),
        Effect.exit(provideSdk(createZip({ file_ids: [0] }), handler)),
        Effect.exit(provideSdk(createZip({ cursor: "cursor", exclude_ids: [0] }), handler)),
        // @ts-expect-error JavaScript callers can provide unknown request properties.
        Effect.exit(provideSdk(createZip({ file_ids: [1], unexpected: true }), handler)),
        Effect.exit(provideSdk(getZip(0), handler)),
        Effect.exit(provideSdk(cancelZip(0), handler)),
      ]);

      for (const exit of failures) {
        expect(expectFailure<unknown>(exit)).toBeInstanceOf(PutioValidationError);
      }

      expect(requestCount).toBe(0);
    }),
  );
});
