import { Effect } from "effect";
import type { Schema } from "effect";
import { createPutioSdkEffectClient } from "../core/client.js";
import { PutioOperationError, PutioContractError } from "../core/errors.js";
import { describe, expect, it } from "@effect/vitest";

import {
  badCursorFailure,
  itPreservesPage,
  itSendsOkOnly,
} from "../../test/support/domain-fixtures.js";
import {
  expectInvalidInputs,
  expectFailure,
  getFormBody,
  jsonResponse,
  provideSdk,
} from "../../test/support/sdk-test.js";
import { continueTrash, deleteTrash, emptyTrash, listTrash, restoreTrash } from "./trash.js";

const listTrashWithSize = (trashSize: string) =>
  provideSdk(
    listTrash(),
    () =>
      new Response(`{"cursor":null,"files":[],"status":"OK","total":0,"trash_size":${trashSize}}`, {
        headers: { "content-type": "application/json" },
      }),
    { accessToken: "token-123" },
  );

describe("trash domain", () => {
  const { trash } = createPutioSdkEffectClient();
  itSendsOkOnly([
    ["POST", "/v2/trash/empty", emptyTrash()],
    ["POST", "/v2/trash/restore", trash.restore({ file_ids: [1, 2] }), ["file_ids", "1,2"]],
    [
      "POST",
      "/v2/trash/delete",
      trash.delete({ cursor: "cursor-1", useCursor: true }),
      ["cursor", "cursor-1"],
    ],
  ]);

  it.effect("lists trash and continues from a cursor", () =>
    Effect.gen(function* () {
      expect(
        yield* provideSdk(
          listTrash({
            per_page: 2,
          }),
          (request) => {
            expect(request.method).toBe("GET");
            expect(request.url).toBe("https://api.put.io/v2/trash/list?per_page=2");

            return jsonResponse({
              cursor: "cursor-1",
              files: [
                {
                  content_type: null,
                  created_at: "2026-03-17",
                  deleted_at: "2026-03-17",
                  expiration_date: "2026-04-17",
                  extension: null,
                  file_type: "FILE",
                  first_accessed_at: null,
                  folder_type: "REGULAR",
                  icon: null,
                  id: 1,
                  name: "trash.txt",
                  parent_id: null,
                  screenshot: null,
                  size: 1,
                },
              ],
              status: "OK",
              total: 1,
              trash_size: 1,
            });
          },
          { accessToken: "token-123" },
        ),
      ).toMatchObject({ total: 1 });

      expect(
        yield* provideSdk(
          continueTrash("cursor-1", { per_page: 2 }),
          (request) => {
            expect(request.method).toBe("POST");
            expect(request.url).toBe("https://api.put.io/v2/trash/list/continue?per_page=2");
            expect(getFormBody(request).get("cursor")).toBe("cursor-1");

            return jsonResponse({
              cursor: null,
              files: [],
              status: "OK",
            });
          },
          { accessToken: "token-123" },
        ),
      ).toMatchObject({ cursor: null, files: [] });
    }),
  );

  it.effect("rejects invalid trash inputs before transport", () =>
    expectInvalidInputs([
      // @ts-expect-error JavaScript callers can provide null instead of a query object.
      listTrash(null),
      listTrash({ per_page: 0 }),
      // @ts-expect-error JavaScript callers can provide unknown query properties.
      listTrash({ unexpected: true }),
      continueTrash(""),
      continueTrash("cursor", { per_page: 0 }),
      // @ts-expect-error JavaScript callers can provide null instead of a query object.
      continueTrash("cursor", null),
      // @ts-expect-error JavaScript callers can omit both bulk selectors.
      restoreTrash({}),
      restoreTrash({ cursor: "", useCursor: true }),
      restoreTrash({ file_ids: [] }),
      // @ts-expect-error Cursor mode cannot also carry explicit file IDs.
      restoreTrash({ cursor: "cursor", file_ids: [1], useCursor: true }),
      deleteTrash({ file_ids: [0] }),
      // @ts-expect-error File-ID mode cannot also carry a cursor.
      deleteTrash({ cursor: "cursor", file_ids: [1], useCursor: false }),
      // @ts-expect-error Cursor selection must opt into cursor serialization.
      deleteTrash({ cursor: "cursor" }),
    ]),
  );

  it.effect("names a trash continue failure after the continue operation", () =>
    Effect.gen(function* () {
      const failure = yield* badCursorFailure(continueTrash("cursor-1"));

      expect(failure).toBeInstanceOf(PutioOperationError);
      expect(failure).toMatchObject({ domain: "trash", operation: "continue", status: 400 });
    }),
  );

  const trashFile = {
    content_type: "video/mp4",
    created_at: "2026-03-17T00:00:00Z",
    deleted_at: "2026-03-18T00:00:00Z",
    expiration_date: "2026-04-18T00:00:00Z",
    extension: "mp4",
    file_type: "VIDEO" as const,
    first_accessed_at: null,
    folder_type: "REGULAR" as const,
    icon: null,
    id: 11,
    name: "trash.mp4",
    parent_id: 0,
    size: 1,
  };

  const page = {
    cursor: "next",
    files: [
      { ...trashFile, screenshot: null },
      { ...trashFile, id: 3, screenshot: null },
    ],
  };

  itPreservesPage("listTrash", listTrash({ per_page: 2 }), { ...page, total: 7, trash_size: 70 });
  itPreservesPage("continueTrash", continueTrash("previous", { per_page: 2 }), page);

  const listWith = (screenshot: Schema.Json) =>
    provideSdk(
      continueTrash("cursor-1"),
      () => jsonResponse({ cursor: null, files: [{ ...trashFile, screenshot }], status: "OK" }),
      { accessToken: "token-123" },
    );

  it.effect("decodes the trash screenshot shapes and rejects anything else", () =>
    Effect.gen(function* () {
      const url = "https://api.put.io/screenshots/abc.jpg";

      for (const screenshot of [[url], [null], url, null]) {
        expect((yield* listWith(screenshot)).files[0]?.screenshot).toEqual(screenshot);
      }

      for (const screenshot of [[], [url, url], [7], { url }, 7]) {
        expect(expectFailure(yield* Effect.exit(listWith(screenshot)))).toBeInstanceOf(
          PutioContractError,
        );
      }
    }),
  );

  it.effect("rejects sizes that are not finite", () =>
    Effect.gen(function* () {
      expect((yield* listTrashWithSize("1e15")).trash_size).toBe(1e15);
      expect(expectFailure(yield* Effect.exit(listTrashWithSize("1e999")))).toBeInstanceOf(
        PutioContractError,
      );
    }),
  );
});
