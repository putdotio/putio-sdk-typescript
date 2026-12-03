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
import {
  clearRssFeedLogs,
  createRssFeed,
  deleteRssFeed,
  getRssFeed,
  listRssFeedItems,
  listRssFeeds,
  pauseRssFeed,
  resumeRssFeed,
  retryAllRssFeedItems,
  retryRssFeedItem,
  updateRssFeed,
} from "./rss.js";

const rssFeed = {
  created_at: "2026-03-17T00:00:00Z",
  delete_old_files: false,
  extract: false,
  id: 1,
  keyword: null,
  last_error: null,
  last_fetch: null,
  parent_dir_id: 0,
  parentdirid: 0,
  paused: false,
  paused_at: null,
  rss_source_url: "https://example.com/feed.xml",
  start_at: null,
  title: "SDK Feed",
  unwanted_keywords: "",
  updated_at: "2026-03-17T00:00:00Z",
};

describe("rss domain", () => {
  itSendsOkOnly([
    ["POST", "/v2/rss/1/pause", pauseRssFeed(1)],
    ["POST", "/v2/rss/1/resume", resumeRssFeed(1)],
    ["POST", "/v2/rss/1/delete", deleteRssFeed(1)],
    ["POST", "/v2/rss/1/clear-log", clearRssFeedLogs(1)],
    ["POST", "/v2/rss/1/items/2/retry", retryRssFeedItem(1, 2)],
    ["POST", "/v2/rss/1/retry-all", retryAllRssFeedItems(1)],
  ]);

  it.effect("covers rss endpoints", () =>
    Effect.gen(function* () {
      expect(
        yield* provideSdk(listRssFeeds(), () => jsonResponse({ feeds: [rssFeed], status: "OK" }), {
          accessToken: "token-123",
        }),
      ).toHaveLength(1);

      expect(
        yield* provideSdk(getRssFeed(1), () => jsonResponse({ feed: rssFeed, status: "OK" }), {
          accessToken: "token-123",
        }),
      ).toMatchObject({ id: 1 });

      expect(
        yield* provideSdk(
          createRssFeed({
            delete_old_files: true,
            keyword: null,
            parent_dir_id: "newf",
            rss_source_url: "https://example.com/feed.xml",
            title: "SDK Feed",
          }),
          (request) => {
            const body = getFormBody(request);
            expect(body.get("delete_old_files")).toBe("on");
            expect(body.get("dont_process_whole_feed")).toBeNull();
            expect(body.get("parent_dir_id")).toBe("newf");
            expect(body.get("unwanted_keywords")).toBe("");

            return jsonResponse({ feed: rssFeed, status: "OK" });
          },
          { accessToken: "token-123" },
        ),
      ).toMatchObject({ title: "SDK Feed" });

      expect(
        yield* provideSdk(
          createRssFeed({
            delete_old_files: false,
            dont_process_whole_feed: false,
            rss_source_url: "https://example.com/feed.xml",
            title: "SDK Feed",
          }),
          (request) => {
            const body = getFormBody(request);
            expect(body.get("delete_old_files")).toBeNull();
            expect(body.get("dont_process_whole_feed")).toBe("false");

            return jsonResponse({ feed: rssFeed, status: "OK" });
          },
          { accessToken: "token-123" },
        ),
      ).toMatchObject({ title: "SDK Feed" });

      expect(
        yield* provideSdk(
          updateRssFeed(1, {
            delete_old_files: false,
            dont_process_whole_feed: true,
            rss_source_url: "https://example.com/feed.xml",
            title: "SDK Feed",
            unwanted_keywords: "spam",
          }),
          (request) => {
            const body = getFormBody(request);
            expect(body.get("delete_old_files")).toBe("false");
            expect(body.get("dont_process_whole_feed")).toBe("true");
            expect(body.get("unwanted_keywords")).toBe("spam");

            return jsonResponse({ status: "OK" });
          },
          { accessToken: "token-123" },
        ),
      ).toEqual({ status: "OK" });

      expect(
        yield* provideSdk(
          updateRssFeed(1, {
            delete_old_files: true,
            dont_process_whole_feed: false,
            rss_source_url: "https://example.com/feed.xml",
            title: "SDK Feed",
          }),
          (request) => {
            const body = getFormBody(request);
            expect(body.get("delete_old_files")).toBe("true");
            expect(body.get("dont_process_whole_feed")).toBe("false");

            return jsonResponse({ status: "OK" });
          },
          { accessToken: "token-123" },
        ),
      ).toEqual({ status: "OK" });

      expect(
        yield* provideSdk(
          listRssFeedItems(1),
          () =>
            jsonResponse({
              feed: rssFeed,
              items: [
                {
                  detected_date: "2026-03-17",
                  id: 1,
                  is_failed: true,
                  failure_reason: "bad feed",
                  processed_at: "2026-03-17",
                  publish_date: null,
                  title: "Episode 1",
                },
              ],
              status: "OK",
            }),
          { accessToken: "token-123" },
        ),
      ).toMatchObject({ items: [expect.objectContaining({ id: 1 })] });
    }),
  );

  it.effect("rejects invalid rss inputs before transport", () =>
    Effect.gen(function* () {
      let requestCount = 0;

      const handler = () => {
        requestCount += 1;

        return jsonResponse({ status: "OK" });
      };

      const validParams = {
        rss_source_url: "https://example.com/feed.xml",
        title: "SDK Feed",
      };

      const failures = yield* Effect.all([
        Effect.exit(provideSdk(getRssFeed(0), handler)),
        // @ts-expect-error JavaScript callers can provide null instead of feed parameters.
        Effect.exit(provideSdk(createRssFeed(null), handler)),
        Effect.exit(provideSdk(createRssFeed({ ...validParams, rss_source_url: "" }), handler)),
        Effect.exit(provideSdk(createRssFeed({ ...validParams, title: "" }), handler)),
        Effect.exit(provideSdk(createRssFeed({ ...validParams, parent_dir_id: -1 }), handler)),
        Effect.exit(
          provideSdk(
            createRssFeed({
              ...validParams,
              // @ts-expect-error JavaScript callers can provide non-boolean flags.
              delete_old_files: "yes",
            }),
            handler,
          ),
        ),
        Effect.exit(provideSdk(updateRssFeed(0, validParams), handler)),
        // @ts-expect-error JavaScript callers can provide null instead of feed parameters.
        Effect.exit(provideSdk(updateRssFeed(1, null), handler)),
        Effect.exit(provideSdk(pauseRssFeed(0), handler)),
        Effect.exit(provideSdk(resumeRssFeed(0), handler)),
        Effect.exit(provideSdk(deleteRssFeed(0), handler)),
        Effect.exit(provideSdk(listRssFeedItems(0), handler)),
        Effect.exit(provideSdk(clearRssFeedLogs(0), handler)),
        Effect.exit(provideSdk(retryRssFeedItem(0, 1), handler)),
        Effect.exit(provideSdk(retryRssFeedItem(1, 0), handler)),
        Effect.exit(provideSdk(retryAllRssFeedItems(0), handler)),
      ]);

      for (const exit of failures) {
        expect(expectFailure<unknown>(exit)).toBeInstanceOf(PutioValidationError);
      }

      expect(requestCount).toBe(0);
    }),
  );
});
