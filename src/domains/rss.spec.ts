import { Effect } from "effect";
import { createPutioSdkEffectClient } from "../core/client.js";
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
import {
  createRssFeed,
  getRssFeed,
  listRssFeedItems,
  listRssFeeds,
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
  const { rss } = createPutioSdkEffectClient();

  itSendsOkOnly([
    ["POST", "/v2/rss/1/pause", rss.pause(1)],
    ["POST", "/v2/rss/1/resume", rss.resume(1)],
    ["POST", "/v2/rss/1/delete", rss.delete(1)],
    ["POST", "/v2/rss/1/clear-log", rss.clearLogs(1)],
    ["POST", "/v2/rss/1/items/2/retry", retryRssFeedItem(1, 2)],
    ["POST", "/v2/rss/1/retry-all", retryAllRssFeedItems(1)],
  ]);

  it.effect("lists RSS feeds", () =>
    Effect.gen(function* () {
      expect(
        yield* provideSdk(
          listRssFeeds(),
          jsonRoute("GET", "/v2/rss/list", { feeds: [rssFeed], status: "OK" }),
          { accessToken: "token-123" },
        ),
      ).toHaveLength(1);
    }),
  );

  it.effect("gets an RSS feed", () =>
    Effect.gen(function* () {
      expect(
        yield* provideSdk(
          getRssFeed(1),
          jsonRoute("GET", "/v2/rss/1", { feed: rssFeed, status: "OK" }),
          { accessToken: "token-123" },
        ),
      ).toMatchObject({ id: 1 });
    }),
  );

  it.effect("creates RSS feeds", () =>
    Effect.gen(function* () {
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
            expectRoute(request, "POST", "/v2/rss/create");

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
    }),
  );

  it.effect("updates RSS feeds", () =>
    Effect.gen(function* () {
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
            expectRoute(request, "POST", "/v2/rss/1");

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
    }),
  );

  it.effect("lists RSS feed items", () =>
    Effect.gen(function* () {
      expect(
        yield* provideSdk(
          listRssFeedItems(1),
          jsonRoute("GET", "/v2/rss/1/items", {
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
      const validParams = {
        rss_source_url: "https://example.com/feed.xml",
        title: "SDK Feed",
      };

      yield* expectInvalidInputs([
        getRssFeed(0),
        // @ts-expect-error JavaScript callers can provide null instead of feed parameters.
        createRssFeed(null),
        createRssFeed({ ...validParams, rss_source_url: "" }),
        createRssFeed({ ...validParams, title: "" }),
        createRssFeed({ ...validParams, parent_dir_id: -1 }),
        createRssFeed({
          ...validParams,
          // @ts-expect-error JavaScript callers can provide non-boolean flags.
          delete_old_files: "yes",
        }),
        updateRssFeed(0, validParams),
        // @ts-expect-error JavaScript callers can provide null instead of feed parameters.
        updateRssFeed(1, null),
        rss.pause(0),
        rss.resume(0),
        rss.delete(0),
        listRssFeedItems(0),
        rss.clearLogs(0),
        retryRssFeedItem(0, 1),
        retryRssFeedItem(1, 0),
        retryAllRssFeedItems(0),
      ]);
    }),
  );
});
