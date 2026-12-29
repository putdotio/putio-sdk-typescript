import { Effect } from "effect";
import { expect, it } from "@effect/vitest";

import type { PutioSdkContext } from "../../src/core/http.js";

import { expectFailure, getFormBody, jsonResponse, provideSdk } from "./sdk-test.js";

export const sharedFile = {
  content_type: null,
  created_at: "2026-03-17T00:00:00Z",
  crc32: null,
  extension: null,
  file_type: "FOLDER" as const,
  first_accessed_at: null,
  folder_type: "REGULAR" as const,
  icon: null,
  id: 7,
  is_hidden: false,
  is_mp4_available: false,
  is_shared: true,
  name: "Shared",
  opensubtitles_hash: null,
  parent_id: null,
  screenshot: null,
  size: 0,
  updated_at: "2026-03-17T00:00:00Z",
};

export const itPreservesPage = <A, E>(
  operation: string,
  call: Effect.Effect<A, E, PutioSdkContext>,
  page: Omit<NoInfer<A>, "status">,
) =>
  it.effect(`preserves the page and next cursor for ${operation}`, () =>
    Effect.gen(function* () {
      const result = yield* provideSdk(call, () => jsonResponse({ ...page, status: "OK" }), {
        accessToken: "token-123",
      });

      expect(result).toMatchObject(page);
    }),
  );

const badCursor = () =>
  jsonResponse({ error_message: "Bad cursor", status_code: 400 }, { status: 400 });

export const badCursorFailure = <A, E>(effect: Effect.Effect<A, E, PutioSdkContext>) =>
  Effect.exit(provideSdk(effect, badCursor, { accessToken: "token-123" })).pipe(
    Effect.map((exit) => expectFailure<unknown>(exit)),
  );

type OkOnlyRoute = readonly [
  string,
  string,
  Effect.Effect<unknown, { readonly _tag: string }, PutioSdkContext>,
  ...Array<readonly [string, string]>,
];

export const itSendsOkOnly = (routes: ReadonlyArray<OkOnlyRoute>) =>
  it.effect.each(routes)("sends an OK-only operation to %s %s", ([method, path, effect, ...form]) =>
    Effect.gen(function* () {
      let requestCount = 0;
      yield* provideSdk(
        effect,
        (request) => {
          requestCount += 1;
          expect(request.method).toBe(method);
          expect(new URL(request.url).pathname).toBe(path);

          if (form.length > 0) {
            expect([...getFormBody(request)]).toEqual(form);
          }

          return jsonResponse({ status: "OK" });
        },
        { accessToken: "token-123" },
      );
      expect(requestCount).toBe(1);
    }),
  );
