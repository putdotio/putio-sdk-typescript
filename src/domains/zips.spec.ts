import { Effect } from "effect";
import { describe, expect, it } from "@effect/vitest";

import {
  expectRoute,
  jsonRoute,
  expectInvalidInputs,
  getFormBody,
  jsonResponse,
  provideSdk,
} from "../../test/support/sdk-test.js";
import { itSendsOkOnly } from "../../test/support/domain-fixtures.js";
import { cancelZip, createZip, getZip, listZips } from "./zips.js";

describe("zips domain", () => {
  itSendsOkOnly([["GET", "/v2/zips/9/cancel", cancelZip(9)]]);

  it.effect("lists ZIP archives", () =>
    Effect.gen(function* () {
      expect(
        yield* provideSdk(
          listZips(),
          jsonRoute("GET", "/v2/zips/list", {
            status: "OK",
            zips: [{ created_at: "2026-03-17", id: 1 }],
          }),
          { accessToken: "token-123" },
        ),
      ).toHaveLength(1);
    }),
  );

  it.effect("sends the cursor, exclusions and file IDs when creating a ZIP", () =>
    Effect.gen(function* () {
      expect(
        yield* provideSdk(
          createZip({
            cursor: "cursor-1",
            exclude_ids: [2],
            file_ids: [1],
          }),
          (request) => {
            expectRoute(request, "POST", "/v2/zips/create");

            const body = getFormBody(request);
            expect(body.get("cursor")).toBe("cursor-1");
            expect(body.get("exclude_ids")).toBe("2");
            expect(body.get("file_ids")).toBe("1");

            return jsonResponse({ status: "OK", zip_id: 9 });
          },
          { accessToken: "token-123" },
        ),
      ).toBe(9);
    }),
  );

  it.effect("reads ZIP completion and missing files", () =>
    Effect.gen(function* () {
      expect(
        yield* provideSdk(
          getZip(9),
          jsonRoute("GET", "/v2/zips/9", {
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
    expectInvalidInputs([
      // @ts-expect-error JavaScript callers can provide null instead of a request object.
      createZip(null),
      // @ts-expect-error A zip needs a cursor or file IDs.
      createZip({}),
      // @ts-expect-error Excluded IDs alone select nothing.
      createZip({ exclude_ids: [7] }),
      createZip({ cursor: "" }),
      createZip({ file_ids: [] }),
      createZip({ file_ids: [0] }),
      createZip({ cursor: "cursor", exclude_ids: [0] }),
      // @ts-expect-error JavaScript callers can provide unknown request properties.
      createZip({ file_ids: [1], unexpected: true }),
      getZip(0),
      cancelZip(0),
    ]),
  );
});
