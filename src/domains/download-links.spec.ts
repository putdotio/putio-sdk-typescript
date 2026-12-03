import { PutioOperationError, PutioValidationError } from "../core/errors.js";
import { Effect } from "effect";
import { describe, expect, expectTypeOf, it } from "@effect/vitest";

import {
  expectFailure,
  getFormBody,
  jsonResponse,
  provideSdk,
} from "../../test/support/sdk-test.js";
import { createDownloadLinks, getDownloadLinks } from "./download-links.js";
import type { DownloadLinksCreateInput } from "./download-links.js";

describe("download links domain", () => {
  it("requires a selector in download-link selections", () => {
    type Input = DownloadLinksCreateInput;

    expectTypeOf<{ readonly cursor: string }>().toExtend<Input>();
    expectTypeOf<{ readonly ids: ReadonlyArray<number> }>().toExtend<Input>();
    expectTypeOf<{
      readonly cursor: string;
      readonly excludeIds: ReadonlyArray<number>;
    }>().toExtend<Input>();
    expectTypeOf<Record<never, never>>().not.toExtend<Input>();
    expectTypeOf<{ readonly excludeIds: ReadonlyArray<number> }>().not.toExtend<Input>();
    expectTypeOf(createDownloadLinks).parameters.toEqualTypeOf<[input: Input]>();
  });

  it.effect("covers download link endpoints", () =>
    Effect.gen(function* () {
      expect(
        yield* provideSdk(
          createDownloadLinks({
            cursor: "cursor-1",
            ids: [7, 8],
          }),
          (request) => {
            const body = getFormBody(request);
            expect(body.get("cursor")).toBe("cursor-1");
            expect(body.get("file_ids")).toBe("7,8");

            return jsonResponse({ id: 17, status: "OK" });
          },
          { accessToken: "token-123" },
        ),
      ).toEqual({ id: 17 });

      expect(
        yield* provideSdk(
          getDownloadLinks(17),
          () =>
            jsonResponse({
              links: {
                download_links: ["https://download.put.io/1"],
                media_links: [],
                mp4_links: [],
              },
              links_status: "DONE",
              status: "OK",
            }),
          { accessToken: "token-123" },
        ),
      ).toMatchObject({
        links_status: "DONE",
      });
    }),
  );

  it.effect("rejects invalid download-link inputs before transport", () =>
    Effect.gen(function* () {
      let requestCount = 0;

      const handler = () => {
        requestCount += 1;

        return jsonResponse({ status: "OK" });
      };

      const failures = yield* Effect.all([
        // @ts-expect-error A download-link task needs a cursor or file IDs.
        Effect.exit(provideSdk(createDownloadLinks(), handler)),
        // @ts-expect-error A download-link task needs a cursor or file IDs.
        Effect.exit(provideSdk(createDownloadLinks({}), handler)),
        // @ts-expect-error Excluded IDs alone select nothing.
        Effect.exit(provideSdk(createDownloadLinks({ excludeIds: [7] }), handler)),
        Effect.exit(provideSdk(createDownloadLinks({ cursor: "" }), handler)),
        Effect.exit(provideSdk(createDownloadLinks({ ids: [] }), handler)),
        Effect.exit(provideSdk(createDownloadLinks({ ids: [0] }), handler)),
        Effect.exit(
          provideSdk(createDownloadLinks({ cursor: "cursor", excludeIds: [0] }), handler),
        ),
        Effect.exit(
          provideSdk(
            // @ts-expect-error JavaScript callers can provide non-numeric task IDs.
            getDownloadLinks("abc/def"),
            handler,
          ),
        ),
        Effect.exit(provideSdk(getDownloadLinks(0), handler)),
      ]);

      for (const exit of failures) {
        expect(expectFailure<unknown>(exit)).toBeInstanceOf(PutioValidationError);
      }

      expect(requestCount).toBe(0);
    }),
  );

  it.effect("maps a missing download link task to an operation failure", () =>
    Effect.gen(function* () {
      const failure = yield* Effect.exit(
        provideSdk(
          getDownloadLinks(9),
          () =>
            jsonResponse(
              {
                error_message: "Missing",
                error_type: "LINKS_NOT_FOUND",
                status_code: 404,
              },
              { status: 404 },
            ),
          { accessToken: "token-123" },
        ),
      );

      const error = expectFailure(failure);
      expect(error).toBeInstanceOf(PutioOperationError);
      expect(error).toMatchObject({
        domain: "downloadLinks",
        operation: "get",
        status: 404,
      });
    }),
  );
});
