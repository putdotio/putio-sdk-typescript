import { Effect } from "effect";
import { PutioValidationError } from "../core/errors.js";
import { describe, expect, it } from "@effect/vitest";

import { expectFailure, jsonResponse, provideSdk } from "../../test/support/sdk-test.js";
import { createAppSpecificPassword } from "./app-specific-passwords.js";
import { createDownloadLinks } from "./download-links.js";
import { listEvents } from "./events.js";
import { copyFile, getFileChild, searchFiles, setFileSort, touchFiles } from "./files.js";
import { createOAuthApp, getOAuthApp, setOAuthAppIcon, updateOAuthApp } from "./oauth.js";
import { getPodcastLinks } from "./podcast.js";
import { createRssFeed, updateRssFeed } from "./rss.js";
import {
  cloneSharedFiles,
  continuePublicShareFiles,
  listPublicShareFiles,
  shareFiles,
  unshareFile,
} from "./sharing.js";

describe("request input validation", () => {
  it.effect("rejects excess input properties before sending a request", () =>
    Effect.gen(function* () {
      let requestCount = 0;

      const handler = () => {
        requestCount += 1;

        return jsonResponse({ status: "OK" });
      };

      const config = { accessToken: "token-123" };

      const failures = yield* Effect.all([
        Effect.exit(
          provideSdk(
            createAppSpecificPassword({
              note: "Audit device",
              // @ts-expect-error JavaScript callers can supply excess properties.
              unexpected: true,
            }),
            handler,
            config,
          ),
        ),
        Effect.exit(
          provideSdk(
            createDownloadLinks({
              ids: [1],
              // @ts-expect-error JavaScript callers can supply excess properties.
              unexpected: true,
            }),
            handler,
            config,
          ),
        ),
        Effect.exit(
          provideSdk(
            listEvents({
              // @ts-expect-error JavaScript callers can supply excess properties.
              unexpected: true,
            }),
            handler,
            config,
          ),
        ),
        Effect.exit(
          provideSdk(
            getFileChild({
              name: "audit.txt",
              parentId: 0,
              // @ts-expect-error JavaScript callers can supply excess properties.
              unexpected: true,
            }),
            handler,
            config,
          ),
        ),
        Effect.exit(
          provideSdk(
            copyFile({
              fileId: 1,
              parentId: 0,
              // @ts-expect-error JavaScript callers can supply excess properties.
              unexpected: true,
            }),
            handler,
            config,
          ),
        ),
        Effect.exit(
          provideSdk(
            touchFiles({
              fileIds: [1],
              // @ts-expect-error JavaScript callers can supply excess properties.
              unexpected: true,
            }),
            handler,
            config,
          ),
        ),
        Effect.exit(
          provideSdk(
            searchFiles({
              query: "audit",
              // @ts-expect-error JavaScript callers can supply excess properties.
              unexpected: true,
            }),
            handler,
            config,
          ),
        ),
        Effect.exit(
          provideSdk(
            setFileSort({
              fileId: 0,
              sortBy: "NAME_ASC",
              // @ts-expect-error JavaScript callers can supply excess properties.
              unexpected: true,
            }),
            handler,
            config,
          ),
        ),
        Effect.exit(
          provideSdk(
            getOAuthApp(1, {
              // @ts-expect-error JavaScript callers can supply excess properties.
              unexpected: true,
            }),
            handler,
            config,
          ),
        ),
        Effect.exit(
          provideSdk(
            getOAuthApp(1, {
              // @ts-expect-error JavaScript callers can collide with positional fields.
              id: 2,
            }),
            handler,
            config,
          ),
        ),
        Effect.exit(
          provideSdk(
            setOAuthAppIcon(1, {
              icon: new Blob(["icon"]),
              // @ts-expect-error JavaScript callers can supply excess properties.
              unexpected: true,
            }),
            handler,
            config,
          ),
        ),
        Effect.exit(
          provideSdk(
            createOAuthApp({
              callback: "https://example.test/callback",
              description: "Audit application",
              name: "Audit app",
              // @ts-expect-error JavaScript callers can supply excess properties.
              unexpected: true,
              website: "https://example.test",
            }),
            handler,
            config,
          ),
        ),
        Effect.exit(
          provideSdk(
            updateOAuthApp({
              callback: "https://example.test/callback",
              description: "Audit application",
              id: 1,
              // @ts-expect-error JavaScript callers can supply excess properties.
              unexpected: true,
              website: "https://example.test",
            }),
            handler,
            config,
          ),
        ),
        Effect.exit(
          provideSdk(
            getPodcastLinks({
              parentId: 0,
              // @ts-expect-error JavaScript callers can supply excess properties.
              unexpected: true,
            }),
            handler,
            config,
          ),
        ),
        Effect.exit(
          provideSdk(
            createRssFeed({
              rss_source_url: "https://example.test/feed.xml",
              title: "Audit feed",
              // @ts-expect-error JavaScript callers can supply excess properties.
              unexpected: true,
            }),
            handler,
            config,
          ),
        ),
        Effect.exit(
          provideSdk(
            updateRssFeed(1, {
              rss_source_url: "https://example.test/feed.xml",
              title: "Audit feed",
              // @ts-expect-error JavaScript callers can supply excess properties.
              unexpected: true,
            }),
            handler,
            config,
          ),
        ),
        Effect.exit(
          provideSdk(
            cloneSharedFiles({
              ids: [1],
              // @ts-expect-error JavaScript callers can supply excess properties.
              unexpected: true,
            }),
            handler,
            config,
          ),
        ),
        Effect.exit(
          provideSdk(
            shareFiles({
              ids: [1],
              target: { type: "everyone" },
              // @ts-expect-error JavaScript callers can supply excess properties.
              unexpected: true,
            }),
            handler,
            config,
          ),
        ),
        Effect.exit(
          provideSdk(
            unshareFile({
              fileId: 1,
              // @ts-expect-error JavaScript callers can supply excess properties.
              unexpected: true,
            }),
            handler,
            config,
          ),
        ),
        Effect.exit(
          provideSdk(
            listPublicShareFiles({
              // @ts-expect-error JavaScript callers can supply excess properties.
              unexpected: true,
            }),
            handler,
            config,
          ),
        ),
        Effect.exit(
          provideSdk(
            continuePublicShareFiles("cursor", {
              // @ts-expect-error JavaScript callers can supply excess properties.
              unexpected: true,
            }),
            handler,
            config,
          ),
        ),
      ]);

      for (const exit of failures) {
        expect(expectFailure<unknown>(exit)).toBeInstanceOf(PutioValidationError);
      }

      expect(requestCount).toBe(0);
    }),
  );
});
