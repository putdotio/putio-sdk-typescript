import { Effect } from "effect";
import { PutioOperationError, PutioContractError, PutioValidationError } from "../core/errors.js";
import { describe, expect, expectTypeOf, it } from "@effect/vitest";

import { sharedFile, itSendsOkOnly } from "../../test/support/domain-fixtures.js";
import {
  expectFailure,
  getFormBody,
  jsonResponse,
  provideSdk,
} from "../../test/support/sdk-test.js";
import {
  cloneSharedFiles,
  continuePublicShareFiles,
  createPublicShare,
  deletePublicShare,
  getPublicShare,
  getPublicShareFileUrl,
  getSharedWith,
  getSharingCloneInfo,
  listPublicShareFiles,
  listPublicShares,
  listSharedFiles,
  shareFiles,
  unshareFile,
} from "./sharing.js";

const publicShare = (fileType: string) =>
  provideSdk(
    getPublicShare(),
    () =>
      jsonResponse({
        public_share: {
          created_at: "2026-03-17T00:00:00Z",
          expiration_date: "2026-03-18T00:00:00Z",
          id: 3,
          owner: { name: "sdk" },
          push_token: "push-token",
          token: "public-token",
          user_file: { file_type: fileType, id: 7, name: "Shared" },
        },
        status: "OK",
      }),
    { accessToken: "token-123" },
  );

describe("sharing domain", () => {
  itSendsOkOnly([["DELETE", "/v2/public_share/1", deletePublicShare(1)]]);

  it.effect("covers sharing endpoints", () =>
    Effect.gen(function* () {
      expect(
        yield* provideSdk(
          cloneSharedFiles({ ids: [7] }),
          (request) => {
            expect(getFormBody(request).get("file_ids")).toBe("7");
            expect(getFormBody(request).get("parent_id")).toBe("0");

            return jsonResponse({ id: 9, status: "OK" });
          },
          { accessToken: "token-123" },
        ),
      ).toEqual({ id: 9 });

      expect(
        yield* provideSdk(
          cloneSharedFiles({
            cursor: "cursor-1",
            ids: [7],
            parentId: 5,
          }),
          (request) => {
            const body = getFormBody(request);
            expect(body.get("cursor")).toBe("cursor-1");
            expect(body.get("file_ids")).toBe("7");
            expect(body.get("parent_id")).toBe("5");

            return jsonResponse({ id: 10, status: "OK" });
          },
          { accessToken: "token-123" },
        ),
      ).toEqual({ id: 10 });

      expect(
        yield* provideSdk(
          getSharingCloneInfo(10),
          () => jsonResponse({ shared_file_clone_status: "DONE", status: "OK" }),
          { accessToken: "token-123" },
        ),
      ).toMatchObject({ shared_file_clone_status: "DONE" });

      expect(
        yield* provideSdk(
          shareFiles({
            ids: [7],
            target: {
              type: "everyone",
            },
          }),
          (request) => {
            expect(getFormBody(request).get("friends")).toBe("everyone");

            return jsonResponse({ status: "OK" });
          },
          { accessToken: "token-123" },
        ),
      ).toEqual({ status: "OK" });

      expect(
        yield* provideSdk(
          shareFiles({
            cursor: "cursor-1",
            ids: [7],
            target: {
              friendNames: ["sdk-user", "sdk"],
              type: "friends",
            },
          }),
          (request) => {
            const body = getFormBody(request);
            expect(body.get("cursor")).toBe("cursor-1");
            expect(body.get("file_ids")).toBe("7");
            expect(body.get("friends")).toBe("sdk-user,sdk");

            return jsonResponse({ status: "OK" });
          },
          { accessToken: "token-123" },
        ),
      ).toEqual({ status: "OK" });

      const emptyFriendsExit = yield* Effect.exit(
        provideSdk(
          shareFiles({
            ids: [7],
            target: {
              friendNames: [],
              type: "friends",
            },
          }),
          () => {
            throw new Error("request should not execute");
          },
          { accessToken: "token-123" },
        ),
      );

      expect(expectFailure(emptyFriendsExit)).toBeInstanceOf(PutioValidationError);

      expect(
        yield* provideSdk(
          listSharedFiles(),
          () =>
            jsonResponse({
              shared: [{ ...sharedFile, shared_with: "everyone" }],
              status: "OK",
            }),
          { accessToken: "token-123" },
        ),
      ).toHaveLength(1);

      expect(
        yield* provideSdk(
          getSharedWith(7),
          () =>
            jsonResponse({
              share_type: "friends",
              shares: [
                { share_id: 1, user_avatar_url: "https://put.io/avatar.png", user_name: "Altay" },
              ],
              status: "OK",
            }),
          { accessToken: "token-123" },
        ),
      ).toMatchObject({ share_type: "friends" });

      yield* provideSdk(
        unshareFile({
          fileId: 7,
        }),
        (request) => {
          expect(getFormBody(request).get("shares")).toBe("everyone");

          return jsonResponse({ status: "OK" });
        },
        { accessToken: "token-123" },
      );

      yield* provideSdk(
        unshareFile({
          fileId: 7,
          shares: [1, "everyone"],
        }),
        (request) => {
          expect(getFormBody(request).get("shares")).toBe("1,everyone");

          return jsonResponse({ status: "OK" });
        },
        { accessToken: "token-123" },
      );

      expect(
        yield* provideSdk(
          createPublicShare(7),
          () =>
            jsonResponse({
              public_share: {
                created_at: "2026-03-17",
                expiration_date: "2026-04-17",
                id: 1,
                owner: { name: "put.io" },
                push_token: "push",
                token: "public-token",
                user_file: {
                  file_type: "FOLDER",
                  id: 7,
                  name: "Shared",
                },
              },
              status: "OK",
            }),
          { accessToken: "token-123" },
        ),
      ).toMatchObject({ id: 1 });

      expect(
        yield* provideSdk(
          listPublicShares(),
          () =>
            jsonResponse({
              public_shares: [
                {
                  created_at: "2026-03-17",
                  expiration_date: "2026-04-17",
                  id: 1,
                  owner: { name: "put.io" },
                  push_token: "push",
                  token: "public-token",
                  user_file: {
                    file_type: "FOLDER",
                    id: 7,
                    name: "Shared",
                  },
                },
              ],
              status: "OK",
            }),
          { accessToken: "token-123" },
        ),
      ).toHaveLength(1);

      expect(
        yield* provideSdk(
          getPublicShare(),
          () =>
            jsonResponse({
              public_share: {
                created_at: "2026-03-17",
                expiration_date: "2026-04-17",
                id: 1,
                owner: { name: "put.io" },
                push_token: "push",
                token: "public-token",
                user_file: {
                  file_type: "FOLDER",
                  id: 7,
                  name: "Shared",
                },
              },
              status: "OK",
            }),
          { accessToken: "token-123" },
        ),
      ).toMatchObject({ token: "public-token" });

      expect(
        yield* provideSdk(
          listPublicShareFiles({
            parent_id: 7,
            total: 1,
          }),
          (request) => {
            expect(request.url).toBe(
              "https://api.put.io/v2/public_share/files/list?parent_id=7&total=1",
            );

            return jsonResponse({
              breadcrumbs: [[0, "Root"]],
              cursor: null,
              files: [sharedFile],
              parent: sharedFile,
              status: "OK",
              total: 1,
            });
          },
          { accessToken: "token-123" },
        ),
      ).toMatchObject({ total: 1 });

      expect(
        yield* provideSdk(
          continuePublicShareFiles("cursor-1", { per_page: 2 }),
          (request) => {
            expect(request.url).toBe(
              "https://api.put.io/v2/public_share/files/list/continue?per_page=2",
            );
            expect(getFormBody(request).get("cursor")).toBe("cursor-1");

            return jsonResponse({
              cursor: null,
              files: [sharedFile],
              parent: sharedFile,
              status: "OK",
              total: 1,
            });
          },
          { accessToken: "token-123" },
        ),
      ).toMatchObject({ files: [expect.objectContaining({ id: 7 })] });

      expect(
        yield* provideSdk(
          getPublicShareFileUrl(7),
          () => jsonResponse({ status: "OK", url: "https://download.put.io/public-share" }),
          { accessToken: "token-123" },
        ),
      ).toBe("https://download.put.io/public-share");
    }),
  );

  it.effect("rejects invalid sharing inputs before transport", () =>
    Effect.gen(function* () {
      let requestCount = 0;

      const handler = () => {
        requestCount += 1;

        return jsonResponse({ status: "OK" });
      };

      const failures = yield* Effect.all([
        // @ts-expect-error JavaScript callers can provide null instead of a request object.
        Effect.exit(provideSdk(cloneSharedFiles(null), handler)),
        Effect.exit(provideSdk(cloneSharedFiles({ cursor: "" }), handler)),
        Effect.exit(provideSdk(cloneSharedFiles({ ids: [0] }), handler)),
        Effect.exit(provideSdk(cloneSharedFiles({ ids: [7], parentId: -1 }), handler)),
        // @ts-expect-error A clone needs a cursor or file IDs.
        Effect.exit(provideSdk(cloneSharedFiles({}), handler)),
        // @ts-expect-error Excluded IDs alone select nothing.
        Effect.exit(provideSdk(cloneSharedFiles({ excludeIds: [7] }), handler)),
        Effect.exit(provideSdk(cloneSharedFiles({ ids: [] }), handler)),
        // @ts-expect-error A share needs a cursor or file IDs.
        Effect.exit(provideSdk(shareFiles({ target: { type: "everyone" } }), handler)),
        Effect.exit(provideSdk(shareFiles({ ids: [], target: { type: "everyone" } }), handler)),
        // @ts-expect-error Public share lists sort by the file sort values.
        Effect.exit(provideSdk(listPublicShareFiles({ sort_by: "NEWEST" }), handler)),
        // @ts-expect-error Public share lists sort by the file sort values.
        Effect.exit(provideSdk(listPublicShareFiles({ sort: "NEWEST" }), handler)),
        Effect.exit(provideSdk(getSharingCloneInfo(0), handler)),
        // @ts-expect-error JavaScript callers can provide null instead of a request object.
        Effect.exit(provideSdk(shareFiles(null), handler)),
        Effect.exit(provideSdk(shareFiles({ ids: [0], target: { type: "everyone" } }), handler)),
        Effect.exit(
          provideSdk(
            shareFiles({
              ids: [7],
              target: { friendNames: [""], type: "friends" },
            }),
            handler,
          ),
        ),
        Effect.exit(provideSdk(getSharedWith(0), handler)),
        Effect.exit(provideSdk(unshareFile({ fileId: 0 }), handler)),
        Effect.exit(provideSdk(unshareFile({ fileId: 7, shares: [0] }), handler)),
        Effect.exit(provideSdk(createPublicShare(0), handler)),
        Effect.exit(provideSdk(deletePublicShare(0), handler)),
        // @ts-expect-error JavaScript callers can provide null instead of a query object.
        Effect.exit(provideSdk(listPublicShareFiles(null), handler)),
        Effect.exit(provideSdk(listPublicShareFiles({ parent_id: -1 }), handler)),
        Effect.exit(provideSdk(listPublicShareFiles({ per_page: 0 }), handler)),
        Effect.exit(provideSdk(continuePublicShareFiles(""), handler)),
        // @ts-expect-error JavaScript callers can provide null instead of a query object.
        Effect.exit(provideSdk(continuePublicShareFiles("cursor", null), handler)),
        Effect.exit(provideSdk(continuePublicShareFiles("cursor", { per_page: 0 }), handler)),
        Effect.exit(provideSdk(getPublicShareFileUrl(0), handler)),
      ]);

      for (const exit of failures) {
        expect(expectFailure<unknown>(exit)).toBeInstanceOf(PutioValidationError);
      }

      expect(requestCount).toBe(0);
    }),
  );

  it.effect("requires the breadcrumbs a public share list asked for", () =>
    Effect.gen(function* () {
      const listing = yield* provideSdk(
        listPublicShareFiles({ breadcrumbs: 1 }),
        () =>
          jsonResponse({
            breadcrumbs: [[7, "Shared"]],
            cursor: null,
            files: [],
            parent: sharedFile,
            status: "OK",
          }),
        { accessToken: "token-123" },
      );

      expectTypeOf(listing.breadcrumbs).toEqualTypeOf<ReadonlyArray<readonly [number, string]>>();
      expect(listing.breadcrumbs).toEqual([[7, "Shared"]]);

      const exit = yield* Effect.exit(
        provideSdk(
          listPublicShareFiles({ breadcrumbs: 1 }),
          () => jsonResponse({ cursor: null, files: [], parent: sharedFile, status: "OK" }),
          { accessToken: "token-123" },
        ),
      );

      expect(expectFailure(exit)).toBeInstanceOf(PutioContractError);
      expect(expectFailure(exit)).toMatchObject({
        missingField: "breadcrumbs",
      });
    }),
  );

  it.effect("rejects a public share whose file type is outside the file types", () =>
    Effect.gen(function* () {
      expect((yield* publicShare("FOLDER")).user_file.file_type).toBe("FOLDER");
      expect(expectFailure(yield* Effect.exit(publicShare("folder")))).toBeInstanceOf(
        PutioContractError,
      );
    }),
  );

  it.effect("maps a missing public share file URL to a sharing operation failure", () =>
    Effect.gen(function* () {
      const failure = yield* Effect.exit(
        provideSdk(
          getPublicShareFileUrl(7),
          () =>
            jsonResponse(
              {
                error_message: "Missing",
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
        domain: "sharing",
        operation: "getPublicShareFileUrl",
        status: 404,
      });
    }),
  );
});
