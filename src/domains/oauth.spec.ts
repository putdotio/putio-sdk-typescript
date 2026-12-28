import { Effect } from "effect";
import { describe, expect, it } from "@effect/vitest";

import {
  expectRoute,
  jsonRoute,
  expectInvalidInputs,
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
  const app = {
    callback: "https://example.com/callback",
    description: "SDK app",
    has_icon: false,
    hidden: false,
    id: 9,
    name: "SDK app",
    secret: "secret",
    website: "https://example.com",
  };

  itSendsOkOnly([["POST", "/v2/oauth/apps/9/delete", deleteOAuthApp(9)]]);

  it("builds the OAuth authorize URL", () => {
    expect(
      buildOAuthAuthorizeUrl({
        oauthToken: "token-123",
        query: { redirect_uri: "https://example.com/callback" },
      }),
    ).toBe(
      "https://api.put.io/v2/oauth2/authorize?redirect_uri=https%3A%2F%2Fexample.com%2Fcallback&oauth_token=token-123",
    );
  });

  it("builds the OAuth app icon request descriptor", () => {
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
  });

  it.effect("queries OAuth apps", () =>
    Effect.gen(function* () {
      expect(
        yield* provideSdk(
          queryOAuthApps(),
          jsonRoute("GET", "/v2/oauth/apps", { apps: [{ ...app, users: 10 }], status: "OK" }),
          { accessToken: "token-123" },
        ),
      ).toHaveLength(1);
    }),
  );

  it.effect("reads an OAuth app with and without edit mode", () =>
    Effect.gen(function* () {
      expect(
        yield* provideSdk(
          getOAuthApp(9, { edit: true }),
          (request) => {
            expect(request.method).toBe("GET");
            expect(request.url).toBe("https://api.put.io/v2/oauth/apps/9/edit");

            return jsonResponse({ app, status: "OK", token: "token-123" });
          },
          { accessToken: "token-123" },
        ),
      ).toMatchObject({ token: "token-123" });

      expect(
        yield* provideSdk(
          getOAuthApp(9),
          (request) => {
            expect(request.url).toBe("https://api.put.io/v2/oauth/apps/9");

            return jsonResponse({ app, status: "OK", token: "token-123" });
          },
          { accessToken: "token-123" },
        ),
      ).toMatchObject({ token: "token-123" });
    }),
  );

  it.effect("sets an OAuth app icon", () =>
    provideSdk(
      setOAuthAppIcon(9, {
        icon: new Blob(["icon"], { type: "image/png" }),
      }),
      (request) => {
        expectRoute(request, "POST", "/v2/oauth/apps/9/icon");

        expect(getFormDataBody(request).get("icon")).toBeInstanceOf(Blob);

        return jsonResponse({ status: "OK" });
      },
      { accessToken: "token-123" },
    ),
  );

  it.effect("creates an OAuth app", () =>
    Effect.gen(function* () {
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
            expectRoute(request, "POST", "/v2/oauth/apps/register");

            const body = getFormDataBody(request);
            expect(body.get("icon")).toBeInstanceOf(Blob);
            expect(body.get("name")).toBe("SDK app");
            expect(body.get("hidden")).toBe("true");

            return jsonResponse({ app: { ...app, hidden: true }, status: "OK" });
          },
          { accessToken: "token-123" },
        ),
      ).toMatchObject({ app: expect.objectContaining({ id: 9 }) });
    }),
  );

  it.effect("updates an OAuth app", () =>
    Effect.gen(function* () {
      expect(
        yield* provideSdk(
          updateOAuthApp({
            callback: "https://example.com/callback",
            description: "Updated SDK app",
            id: 9,
            website: "https://example.com",
          }),
          (request) => {
            expectRoute(request, "POST", "/v2/oauth/apps/9");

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
    }),
  );

  it.effect("regenerates an OAuth app token", () =>
    Effect.gen(function* () {
      expect(
        yield* provideSdk(
          regenerateOAuthAppToken(9),
          jsonRoute("POST", "/v2/oauth/apps/9/regenerate_token", {
            access_token: "new-token",
            status: "OK",
          }),
          { accessToken: "token-123" },
        ),
      ).toBe("new-token");
    }),
  );

  it.effect("lists popular OAuth apps", () =>
    Effect.gen(function* () {
      expect(
        yield* provideSdk(
          getPopularOAuthApps(),
          jsonRoute("GET", "/v2/oauth/apps/popular", {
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
      const validCreateInput = {
        callback: "https://example.com/callback",
        description: "A valid SDK application",
        name: "SDK app",
        website: "https://example.com",
      };

      yield* expectInvalidInputs([
        getOAuthApp(0),
        // @ts-expect-error JavaScript callers can provide invalid option values.
        getOAuthApp(1, { edit: "yes" }),
        setOAuthAppIcon(0, { icon: new Blob(["icon"], { type: "image/png" }) }),
        // @ts-expect-error JavaScript callers can provide non-Blob icon values.
        setOAuthAppIcon(1, { icon: "icon" }),
        createOAuthApp({ ...validCreateInput, name: "app" }),
        createOAuthApp({ ...validCreateInput, description: "too short" }),
        createOAuthApp({ ...validCreateInput, website: "x".repeat(256) }),
        createOAuthApp({ ...validCreateInput, callback: "x".repeat(256) }),
        updateOAuthApp({
          callback: validCreateInput.callback,
          description: "too short",
          id: 1,
          website: validCreateInput.website,
        }),
        deleteOAuthApp(0),
        regenerateOAuthAppToken(0),
      ]);
    }),
  );
});
