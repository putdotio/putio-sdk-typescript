import { Effect } from "effect";
import { PutioOperationError, PutioContractError, PutioValidationError } from "../core/errors.js";
import { describe, expect, expectTypeOf, it } from "@effect/vitest";

import { sharedFile, itPreservesPage, itSendsOkOnly } from "../../test/support/domain-fixtures.js";
import {
  expectRoute,
  jsonRoute,
  expectInvalidInputs,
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

const cloneInfo = (reply: object) =>
  provideSdk(
    getSharingCloneInfo(10),
    (request) => {
      expect(request.method).toBe("GET");
      expect(request.url).toBe("https://api.put.io/v2/sharing/clone/10");

      return jsonResponse({ status: "OK", ...reply });
    },
    { accessToken: "token-123" },
  );

describe("sharing domain", () => {
  const share = {
    created_at: "2026-03-17",
    expiration_date: "2026-04-17",
    id: 1,
    owner: { name: "put.io" },
    push_token: "push",
    token: "public-token",
    user_file: { file_type: "FOLDER", id: 7, name: "Shared" },
  };

  itSendsOkOnly([["DELETE", "/v2/public_share/1", deletePublicShare(1)]]);

  it.effect("reports shared copy progress and requires a reason for failure", () =>
    Effect.gen(function* () {
      for (const state of ["NEW", "PROCESSING", "DONE"]) {
        const info = yield* cloneInfo({ shared_file_clone_status: state });
        expect(info.shared_file_clone_status).toBe(state);
      }

      expect(
        yield* cloneInfo({ shared_file_clone_status: "ERROR", error_msg: "Copy failed" }),
      ).toEqual({
        status: "OK",
        shared_file_clone_status: "ERROR",
        error_msg: "Copy failed",
      });
      const missingReason = yield* Effect.exit(cloneInfo({ shared_file_clone_status: "ERROR" }));
      expect(expectFailure(missingReason)).toBeInstanceOf(PutioContractError);
    }),
  );

  it.effect("clones shared files", () =>
    Effect.gen(function* () {
      expect(
        yield* provideSdk(
          cloneSharedFiles({ ids: [7] }),
          (request) => {
            expect(request.method).toBe("POST");
            expect(request.url).toBe("https://api.put.io/v2/sharing/clone");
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
    }),
  );

  it.effect("shares files with everyone or selected friends", () =>
    Effect.gen(function* () {
      expect(
        yield* provideSdk(
          shareFiles({
            ids: [7],
            target: {
              type: "everyone",
            },
          }),
          (request) => {
            expectRoute(request, "POST", "/v2/files/share");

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
    }),
  );

  it.effect("lists shared files", () =>
    Effect.gen(function* () {
      expect(
        yield* provideSdk(
          listSharedFiles(),
          jsonRoute("GET", "/v2/files/shared", {
            shared: [{ ...sharedFile, shared_with: "everyone" }],
            status: "OK",
          }),
          { accessToken: "token-123" },
        ),
      ).toHaveLength(1);
    }),
  );

  it.effect("reads who a file is shared with", () =>
    Effect.gen(function* () {
      expect(
        yield* provideSdk(
          getSharedWith(7),
          jsonRoute("GET", "/v2/files/7/shared-with-v2", {
            share_type: "friends",
            shares: [
              { share_id: 1, user_avatar_url: "https://put.io/avatar.png", user_name: "Altay" },
            ],
            status: "OK",
          }),
          { accessToken: "token-123" },
        ),
      ).toMatchObject({ share_type: "friends" });
    }),
  );

  it.effect("unshares files from everyone or selected shares", () =>
    Effect.gen(function* () {
      yield* provideSdk(
        unshareFile({
          fileId: 7,
        }),
        (request) => {
          expectRoute(request, "POST", "/v2/files/7/unshare");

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
    }),
  );

  it.effect("creates a public share", () =>
    Effect.gen(function* () {
      expect(
        yield* provideSdk(
          createPublicShare(7),
          jsonRoute("POST", "/v2/public_share/7", { public_share: share, status: "OK" }),
          { accessToken: "token-123" },
        ),
      ).toMatchObject({ id: 1 });
    }),
  );

  it.effect("lists public shares", () =>
    Effect.gen(function* () {
      expect(
        yield* provideSdk(
          listPublicShares(),
          jsonRoute("GET", "/v2/public_share/list", { public_shares: [share], status: "OK" }),
          { accessToken: "token-123" },
        ),
      ).toHaveLength(1);
    }),
  );

  it.effect("gets the current public share", () =>
    Effect.gen(function* () {
      expect(
        yield* provideSdk(
          getPublicShare(),
          jsonRoute("GET", "/v2/public_share", { public_share: share, status: "OK" }),
          { accessToken: "token-123" },
        ),
      ).toMatchObject({ token: "public-token" });
    }),
  );

  it.effect("lists public share files", () =>
    Effect.gen(function* () {
      expect(
        yield* provideSdk(
          listPublicShareFiles({
            parent_id: 7,
            total: 1,
          }),
          (request) => {
            expect(request.method).toBe("GET");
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
    }),
  );

  const page = {
    cursor: "next",
    files: [sharedFile, { ...sharedFile, id: 3 }],
    parent: null,
    total: 7,
  };

  itPreservesPage("listPublicShareFiles", listPublicShareFiles({ per_page: 2, total: 1 }), page);
  itPreservesPage(
    "continuePublicShareFiles",
    continuePublicShareFiles("previous", { per_page: 2 }),
    page,
  );

  it.effect("continues public share files", () =>
    Effect.gen(function* () {
      expect(
        yield* provideSdk(
          continuePublicShareFiles("cursor-1", { per_page: 2 }),
          (request) => {
            expect(request.method).toBe("POST");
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
      ).toMatchObject({ cursor: null, files: [expect.objectContaining({ id: 7 })] });
    }),
  );

  it.effect("gets a public share file URL", () =>
    Effect.gen(function* () {
      expect(
        yield* provideSdk(
          getPublicShareFileUrl(7),
          jsonRoute("GET", "/v2/public_share/files/7/url", {
            status: "OK",
            url: "https://download.put.io/public-share",
          }),
          { accessToken: "token-123" },
        ),
      ).toBe("https://download.put.io/public-share");
    }),
  );

  it.effect("rejects invalid sharing inputs before transport", () =>
    expectInvalidInputs([
      // @ts-expect-error JavaScript callers can provide null instead of a request object.
      cloneSharedFiles(null),
      cloneSharedFiles({ cursor: "" }),
      cloneSharedFiles({ ids: [0] }),
      cloneSharedFiles({ ids: [7], parentId: -1 }),
      // @ts-expect-error A clone needs a cursor or file IDs.
      cloneSharedFiles({}),
      // @ts-expect-error Excluded IDs alone select nothing.
      cloneSharedFiles({ excludeIds: [7] }),
      cloneSharedFiles({ ids: [] }),
      // @ts-expect-error A share needs a cursor or file IDs.
      shareFiles({ target: { type: "everyone" } }),
      shareFiles({ ids: [], target: { type: "everyone" } }),
      // @ts-expect-error Public share lists sort by the file sort values.
      listPublicShareFiles({ sort_by: "NEWEST" }),
      // @ts-expect-error Public share lists sort by the file sort values.
      listPublicShareFiles({ sort: "NEWEST" }),
      getSharingCloneInfo(0),
      // @ts-expect-error JavaScript callers can provide null instead of a request object.
      shareFiles(null),
      shareFiles({ ids: [0], target: { type: "everyone" } }),
      shareFiles({
        ids: [7],
        target: { friendNames: [""], type: "friends" },
      }),
      getSharedWith(0),
      unshareFile({ fileId: 0 }),
      unshareFile({ fileId: 7, shares: [0] }),
      createPublicShare(0),
      deletePublicShare(0),
      // @ts-expect-error JavaScript callers can provide null instead of a query object.
      listPublicShareFiles(null),
      listPublicShareFiles({ parent_id: -1 }),
      listPublicShareFiles({ per_page: 0 }),
      continuePublicShareFiles(""),
      // @ts-expect-error JavaScript callers can provide null instead of a query object.
      continuePublicShareFiles("cursor", null),
      continuePublicShareFiles("cursor", { per_page: 0 }),
      getPublicShareFileUrl(0),
    ]),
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
