import { Effect } from "effect";
import { PutioValidationError } from "../core/errors.js";
import { describe, expect, it } from "@effect/vitest";

import {
  expectFailure,
  getFormDataBody,
  jsonResponse,
  provideSdk,
} from "../../test/support/sdk-test.js";
import { itSendsOkOnly } from "../../test/support/domain-fixtures.js";
import {
  buildOAuthAppIconRequest,
  buildOAuthAuthorizeUrl,
  createOAuthApp,
  deleteOAuthApp,
  getOAuthApp,
  getPopularOAuthApps,
  queryOAuthApps,
  regenerateOAuthAppToken,
  setOAuthAppIcon,
  updateOAuthApp,
} from "./oauth.js";

describe("oauth domain", () => {
  itSendsOkOnly([["POST", "/v2/oauth/apps/9/delete", deleteOAuthApp(9)]]);

  it.effect("covers oauth endpoints and URL helpers", () =>
    Effect.gen(function* () {
      expect(
        buildOAuthAuthorizeUrl({
          oauthToken: "token-123",
          query: { redirect_uri: "https://example.com/callback" },
        }),
      ).toBe(
        "https://api.put.io/v2/oauth2/authorize?redirect_uri=https%3A%2F%2Fexample.com%2Fcallback&oauth_token=token-123",
      );

      expect(
        buildOAuthAppIconRequest({
          id: 9,
          oauthToken: "token-123",
        }),
      ).toEqual({
        headers: {
          Authorization: "Token token-123",
        },
        method: "GET",
        url: "https://api.put.io/v2/oauth/apps/9/icon",
      });

      expect(
        yield* provideSdk(
          queryOAuthApps(),
          () =>
            jsonResponse({
              apps: [
                {
                  callback: "https://example.com/callback",
                  description: "SDK app",
                  has_icon: false,
                  hidden: false,
                  id: 9,
                  name: "SDK app",
                  secret: "secret",
                  users: 10,
                  website: "https://example.com",
                },
              ],
              status: "OK",
            }),
          { accessToken: "token-123" },
        ),
      ).toHaveLength(1);

      expect(
        yield* provideSdk(
          getOAuthApp(9, { edit: true }),
          (request) => {
            expect(request.url).toBe("https://api.put.io/v2/oauth/apps/9/edit");

            return jsonResponse({
              app: {
                callback: "https://example.com/callback",
                description: "SDK app",
                has_icon: false,
                hidden: false,
                id: 9,
                name: "SDK app",
                secret: "secret",
                website: "https://example.com",
              },
              status: "OK",
              token: "token-123",
            });
          },
          { accessToken: "token-123" },
        ),
      ).toMatchObject({ token: "token-123" });

      expect(
        yield* provideSdk(
          getOAuthApp(9),
          (request) => {
            expect(request.url).toBe("https://api.put.io/v2/oauth/apps/9");

            return jsonResponse({
              app: {
                callback: "https://example.com/callback",
                description: "SDK app",
                has_icon: false,
                hidden: false,
                id: 9,
                name: "SDK app",
                secret: "secret",
                website: "https://example.com",
              },
              status: "OK",
              token: "token-123",
            });
          },
          { accessToken: "token-123" },
        ),
      ).toMatchObject({ token: "token-123" });

      yield* provideSdk(
        setOAuthAppIcon(9, {
          icon: new Blob(["icon"], { type: "image/png" }),
        }),
        (request) => {
          expect(getFormDataBody(request).get("icon")).toBeInstanceOf(Blob);

          return jsonResponse({ status: "OK" });
        },
        { accessToken: "token-123" },
      );

      expect(
        yield* provideSdk(
          createOAuthApp({
            callback: "https://example.com/callback",
            description: "SDK app test",
            hidden: true,
            icon: new Blob(["icon"], { type: "image/png" }),
            name: "SDK app",
            website: "https://example.com",
          }),
          (request) => {
            const body = getFormDataBody(request);
            expect(body.get("icon")).toBeInstanceOf(Blob);
            expect(body.get("name")).toBe("SDK app");
            expect(body.get("hidden")).toBe("true");

            return jsonResponse({
              app: {
                callback: "https://example.com/callback",
                description: "SDK app",
                has_icon: false,
                hidden: true,
                id: 9,
                name: "SDK app",
                secret: "secret",
                website: "https://example.com",
              },
              status: "OK",
            });
          },
          { accessToken: "token-123" },
        ),
      ).toMatchObject({ app: expect.objectContaining({ id: 9 }) });

      expect(
        yield* provideSdk(
          updateOAuthApp({
            callback: "https://example.com/callback",
            description: "Updated SDK app",
            id: 9,
            website: "https://example.com",
          }),
          (request) => {
            const body = getFormDataBody(request);
            expect(body.get("description")).toBe("Updated SDK app");

            return jsonResponse({
              app: {
                callback: "https://example.com/callback",
                description: "Updated SDK app",
                has_icon: false,
                id: 9,
                name: "SDK app",
                website: "https://example.com",
              },
              status: "OK",
              token: null,
            });
          },
          { accessToken: "token-123" },
        ),
      ).toMatchObject({ token: null });

      expect(
        yield* provideSdk(
          regenerateOAuthAppToken(9),
          () => jsonResponse({ access_token: "new-token", status: "OK" }),
          { accessToken: "token-123" },
        ),
      ).toBe("new-token");

      expect(
        yield* provideSdk(
          getPopularOAuthApps(),
          () =>
            jsonResponse({
              apps: [
                {
                  description: "Popular SDK app",
                  has_icon: false,
                  hidden: false,
                  id: 10,
                  maker: "put.io",
                  name: "Popular SDK app",
                  users: 99,
                  website: "https://example.com",
                },
              ],
              status: "OK",
            }),
          { accessToken: "token-123" },
        ),
      ).toHaveLength(1);
    }),
  );

  it.effect("rejects invalid oauth app inputs before transport", () =>
    Effect.gen(function* () {
      let requestCount = 0;

      const handler = () => {
        requestCount += 1;

        return jsonResponse({ status: "OK" });
      };

      const validCreateInput = {
        callback: "https://example.com/callback",
        description: "A valid SDK application",
        name: "SDK app",
        website: "https://example.com",
      };

      const failures = yield* Effect.all([
        Effect.exit(provideSdk(getOAuthApp(0), handler)),
        Effect.exit(
          provideSdk(
            // @ts-expect-error JavaScript callers can provide invalid option values.
            getOAuthApp(1, { edit: "yes" }),
            handler,
          ),
        ),
        Effect.exit(
          provideSdk(
            setOAuthAppIcon(0, { icon: new Blob(["icon"], { type: "image/png" }) }),
            handler,
          ),
        ),
        Effect.exit(
          provideSdk(
            // @ts-expect-error JavaScript callers can provide non-Blob icon values.
            setOAuthAppIcon(1, { icon: "icon" }),
            handler,
          ),
        ),
        Effect.exit(provideSdk(createOAuthApp({ ...validCreateInput, name: "app" }), handler)),
        Effect.exit(
          provideSdk(createOAuthApp({ ...validCreateInput, description: "too short" }), handler),
        ),
        Effect.exit(
          provideSdk(createOAuthApp({ ...validCreateInput, website: "x".repeat(256) }), handler),
        ),
        Effect.exit(
          provideSdk(createOAuthApp({ ...validCreateInput, callback: "x".repeat(256) }), handler),
        ),
        Effect.exit(
          provideSdk(
            updateOAuthApp({
              callback: validCreateInput.callback,
              description: "too short",
              id: 1,
              website: validCreateInput.website,
            }),
            handler,
          ),
        ),
        Effect.exit(provideSdk(deleteOAuthApp(0), handler)),
        Effect.exit(provideSdk(regenerateOAuthAppToken(0), handler)),
      ]);

      for (const exit of failures) {
        expect(expectFailure<unknown>(exit)).toBeInstanceOf(PutioValidationError);
      }

      expect(requestCount).toBe(0);
    }),
  );
});
