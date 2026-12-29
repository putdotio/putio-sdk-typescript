import { Effect, Exit, Redacted } from "effect";
import { createPutioSdkEffectClient } from "../core/client.js";
import {
  PutioConfigurationError,
  PutioContractError,
  PutioOperationError,
  PutioValidationError,
} from "../core/errors.js";
import { normalizePutioSdkOptions, PutioSdkConfig } from "../core/http.js";
import type { PutioSdkContext } from "../core/http.js";
import { describe, expect, expectTypeOf, it } from "@effect/vitest";

import { itPreservesPage } from "../../test/support/domain-fixtures.js";
import {
  expectRoute,
  jsonRoute,
  expectInvalidInputs,
  emptyResponse,
  expectFailure,
  getFormBody,
  getFormDataBody,
  jsonResponse,
  provideConfig,
  provideSdk,
} from "../../test/support/sdk-test.js";
import {
  SHARED_WITH_YOU_ROOT_ID,
  buildFileApiContentUrl,
  buildFileApiDownloadUrl,
  buildFileApiMp4DownloadUrl,
  buildFileHlsStreamUrl,
  buildFileXspfPlaylistUrl,
  canWriteFile,
  continueFiles,
  continueSearch,
  convertFileSelectionToMp4,
  convertFilesToMp4,
  copyFile,
  createFileUploadFormData,
  createFileUploadRequest,
  createFolder,
  deleteFileExtraction,
  deleteFileSelection,
  deleteFiles,
  extractFiles,
  findNextFile,
  findNextVideo,
  getApiContentUrl,
  getApiDownloadUrl,
  getApiMp4DownloadUrl,
  getDownloadUrl,
  getFile,
  getFileChild,
  getHlsMasterPlaylist,
  getHlsStreamUrl,
  getMp4Status,
  getStartFrom,
  getXspfPlaylistUrl,
  listActiveMp4Conversions,
  listFileExtractions,
  listFileSubtitles,
  moveFileSelection,
  moveFiles,
  queryFiles,
  renameFile,
  resetFileSortSettings,
  searchFiles,
  setFileSort,
  setFilesWatchStatus,
  setStartFrom,
  touchFiles,
  uploadFile,
} from "./files.js";
import type {
  FileBreadcrumb,
  FileBroad,
  FileQuery,
  FilesListQuery,
  GetFileChildError,
  GetFileError,
} from "./files.js";

const baseFile = {
  content_type: "video/mp4",
  created_at: "2026-03-17T00:00:00Z",
  crc32: null,
  extension: ".mp4",
  file_type: "VIDEO" as const,
  first_accessed_at: null,
  folder_type: "REGULAR" as const,
  icon: null,
  id: 9,
  is_hidden: false,
  is_mp4_available: true,
  is_shared: false,
  name: "SDK File",
  opensubtitles_hash: null,
  parent_id: 0,
  screenshot: null,
  size: 1024,
  updated_at: "2026-03-17T00:00:00Z",
};

const badCursorFailure = <A, E>(effect: Effect.Effect<A, E, PutioSdkContext>) =>
  Effect.exit(
    provideSdk(
      effect,
      () => jsonResponse({ error_message: "Bad cursor", status_code: 400 }, { status: 400 }),
      { accessToken: "token-123" },
    ),
  ).pipe(Effect.map((exit) => expectFailure<unknown>(exit)));

const get = (query: FileQuery | undefined) => getFile({ id: 1, query });

const getChild = (query: FileQuery | undefined) => getFileChild({ name: "a", parentId: 0, query });

describe("files domain", () => {
  const { files } = createPutioSdkEffectClient();

  const accessTokenConfig = { accessToken: "token-123", baseUrl: "https://api.put.io" };
  const downloadToken = "download-123";

  it.effect("preserves a null codec name in subtitle media info", () =>
    Effect.gen(function* () {
      const stream = { codec_type: "subtitle", codec_name: null };

      const file = yield* provideSdk(
        getFile({ id: 9, query: { media_info: 1 } }),
        () =>
          jsonResponse({ file: { ...baseFile, media_info: { streams: [stream] } }, status: "OK" }),
        { accessToken: "token-123" },
      );

      expect(file.media_info?.streams).toEqual([stream]);
    }),
  );

  it.effect.each([-99, 0, 123])("preserves media stream level %s", (level) =>
    Effect.gen(function* () {
      const stream = { codec_name: "mjpeg", codec_type: "video", level };

      const file = yield* provideSdk(
        getFile({ id: 9, query: { media_info: 1 } }),
        () =>
          jsonResponse({ file: { ...baseFile, media_info: { streams: [stream] } }, status: "OK" }),
        { accessToken: "token-123" },
      );

      expect(file.media_info?.streams).toEqual([stream]);
    }),
  );

  it.effect.each([-1, 1.5, "-99", null])("rejects invalid media stream level %s", (level) =>
    Effect.gen(function* () {
      const exit = yield* Effect.exit(
        provideSdk(
          getFile({ id: 9, query: { media_info: 1 } }),
          () =>
            jsonResponse({
              file: { ...baseFile, media_info: { streams: [{ level }] } },
              status: "OK",
            }),
          { accessToken: "token-123" },
        ),
      );

      expect(expectFailure(exit)).toBeInstanceOf(PutioContractError);
    }),
  );

  it.effect("gets a named child with query-conditioned fields", () =>
    Effect.gen(function* () {
      expect(
        yield* provideSdk(
          getFileChild({
            name: "SDK File",
            parentId: 7,
            query: { stream_url: 1 },
          }),
          (request) => {
            const url = new URL(request.url);
            expect(request.method).toBe("GET");
            expect(url.pathname).toBe("/v2/files/7/child");
            expect(url.searchParams.get("name")).toBe("SDK File");
            expect(url.searchParams.get("stream_url")).toBe("1");

            return jsonResponse({
              file: { ...baseFile, stream_url: "https://download.put.io/stream" },
              status: "OK",
            });
          },
          { accessToken: "token-123" },
        ),
      ).toMatchObject({
        id: 9,
        stream_url: "https://download.put.io/stream",
      });
    }),
  );

  it.effect("copies, touches, and checks write access", () =>
    Effect.gen(function* () {
      expect(
        yield* provideSdk(
          copyFile({ fileId: 9, name: "SDK Copy", parentId: 7 }),
          (request) => {
            const body = getFormBody(request);
            expect(request.method).toBe("POST");
            expect(request.url).toBe("https://api.put.io/v2/files/copy");
            expect(body.get("file_id")).toBe("9");
            expect(body.get("name")).toBe("SDK Copy");
            expect(body.get("parent_id")).toBe("7");

            return jsonResponse({
              file: { ...baseFile, id: 10, name: "SDK Copy", parent_id: 7 },
              status: "OK",
            });
          },
          { accessToken: "token-123" },
        ),
      ).toMatchObject({ id: 10, name: "SDK Copy", parent_id: 7 });

      expect(
        yield* provideSdk(
          touchFiles({
            fileIds: [9, 10],
            updatedAt: new Date("2026-08-01T12:30:00.000Z"),
          }),
          (request) => {
            const body = getFormBody(request);
            expect(request.method).toBe("POST");
            expect(request.url).toBe("https://api.put.io/v2/files/touch");
            expect(body.get("file_ids")).toBe("9,10");
            expect(body.get("updated_at")).toBe("2026-08-01T12:30:00.000Z");

            return jsonResponse({ status: "OK" });
          },
          { accessToken: "token-123" },
        ),
      ).toBeUndefined();

      expect(
        yield* provideSdk(
          canWriteFile(9),
          (request) => {
            expect(request.method).toBe("GET");
            expect(request.url).toBe("https://api.put.io/v2/files/9/can-write");

            return jsonResponse({ status: "OK", user_id: 23 });
          },
          { accessToken: "token-123" },
        ),
      ).toBe(23);
    }),
  );

  it.effect("rejects invalid file utility inputs before transport", () =>
    expectInvalidInputs(
      [
        getFileChild({ name: "", parentId: 0 }),
        copyFile({ fileId: 0, parentId: 0 }),
        touchFiles({ fileIds: [] }),
        touchFiles({ fileIds: [9], updatedAt: new Date(Number.NaN) }),
        canWriteFile(0),
      ],
      { accessToken: "token-123" },
    ),
  );

  it.effect("sets and resets folder sort settings", () =>
    Effect.gen(function* () {
      expect(
        yield* provideSdk(
          setFileSort({ fileId: 42, sortBy: "MODIFIED_DESC" }),
          (request) => {
            const body = getFormBody(request);
            expect(request.method).toBe("POST");
            expect(request.url).toBe("https://api.put.io/v2/files/set-sort-by");
            expect(body.get("file_id")).toBe("42");
            expect(body.get("sort_by")).toBe("MODIFIED_DESC");

            return jsonResponse({ status: "OK" });
          },
          { accessToken: "token-123" },
        ),
      ).toBeUndefined();

      expect(
        yield* provideSdk(
          resetFileSortSettings(),
          (request) => {
            expect(request.method).toBe("POST");
            expect(request.url).toBe("https://api.put.io/v2/files/remove-sort-by-settings");

            return jsonResponse({ status: "OK" });
          },
          { accessToken: "token-123" },
        ),
      ).toBeUndefined();
    }),
  );

  it.effect("fetches the served HLS master playlist as text", () =>
    Effect.gen(function* () {
      const master = [
        "#EXTM3U",
        '#EXT-X-STREAM-INF:BANDWIDTH=2376462,CODECS="avc1.42c01e,mp4a.40.2",VIDEO-RANGE=PQ',
        "https://api.put.io/hls/playlist/abc/index-v1-a1.m3u8?oauth_token=download-token-456",
      ].join("\n");

      const playlist = yield* provideSdk(
        getHlsMasterPlaylist(42, {
          downloadToken: "download-token-456",
          maxSubtitleCount: 2,
          playOriginal: false,
          subtitleLanguages: ["en", "tr"],
        }),
        (request) => {
          expect(request.method).toBe("GET");
          expect(request.url).toBe(
            "https://api.put.io/v2/files/42/hls/media.m3u8?max_subtitle_count=2&original=0&subtitle_languages=en%2Ctr",
          );
          expect(request.headers.get("accept")).toContain("mpegurl");
          expect(request.headers.get("authorization")).toBe("Token download-token-456");

          return new Response(master, {
            headers: { "content-type": "application/vnd.apple.mpegurl" },
            status: 200,
          });
        },
        { accessToken: "token-123" },
      );

      expect(playlist).toBe(master);

      expect(
        yield* provideSdk(
          getHlsMasterPlaylist(42, {
            downloadToken: "download-token-456",
            playOriginal: true,
          }),
          (request) => {
            expect(request.url).toBe("https://api.put.io/v2/files/42/hls/media.m3u8?original=1");

            return new Response("#EXTM3U", { status: 200 });
          },
          { accessToken: "token-123" },
        ),
      ).toBe("#EXTM3U");

      const invalidMedia = expectFailure(
        yield* Effect.exit(
          provideSdk(
            getHlsMasterPlaylist(42, {
              downloadToken: "download-token-456",
              playOriginal: true,
            }),
            () =>
              jsonResponse(
                {
                  error_id: null,
                  error_message: "File is not suitable for HLS",
                  error_type: "INVALID_MEDIA",
                  error_uri: "http://api.put.io/v2/docs",
                  extra: {},
                  status: "ERROR",
                  status_code: 400,
                },
                { status: 400 },
              ),
            { accessToken: "token-123" },
          ),
        ),
      );

      expect(invalidMedia).toBeInstanceOf(PutioOperationError);
      expect(invalidMedia).toMatchObject({
        domain: "files",
        operation: "hlsMasterPlaylist",
        status: 400,
      });
      expect(invalidMedia).toHaveProperty("body.error_type", "INVALID_MEDIA");

      expect(
        expectFailure(
          yield* Effect.exit(
            provideSdk(
              getHlsMasterPlaylist(0, { downloadToken: "download-token-456" }),
              () => emptyResponse(),
              {
                accessToken: "token-123",
              },
            ),
          ),
        ),
      ).toBeInstanceOf(PutioValidationError);

      expect(
        expectFailure(
          yield* Effect.exit(
            provideSdk(getHlsMasterPlaylist(42, { downloadToken: "" }), () => emptyResponse(), {
              accessToken: "token-123",
            }),
          ),
        ),
      ).toBeInstanceOf(PutioValidationError);
    }),
  );

  it.effect("accepts the virtual sharing tree ids for list and get, and still rejects -1", () =>
    Effect.gen(function* () {
      const sharedRoot = yield* provideSdk(
        queryFiles(SHARED_WITH_YOU_ROOT_ID),
        (request) => {
          expect(request.url).toBe("https://api.put.io/v2/files/list?parent_id=-2");

          return jsonResponse({
            cursor: null,
            files: [{ ...baseFile, file_type: "FOLDER", id: -7000, name: "sharer", parent_id: -2 }],
            parent: { ...baseFile, file_type: "FOLDER", id: -2, name: "Items shared with you" },
            status: "OK",
          });
        },
        { accessToken: "token-123" },
      );

      expect(sharedRoot.files[0]?.id).toBe(-7000);

      const sharerFolder = yield* provideSdk(
        getFile({ id: -7000 }),
        (request) => {
          expect(request.url).toBe("https://api.put.io/v2/files/-7000");

          return jsonResponse({
            file: { ...baseFile, file_type: "FOLDER", id: -7000, name: "sharer" },
            status: "OK",
          });
        },
        { accessToken: "token-123" },
      );

      expect(sharerFolder.id).toBe(-7000);

      const negativeIdFailures = yield* Effect.all([
        Effect.exit(
          provideSdk(queryFiles(-1), () => emptyResponse(), { accessToken: "token-123" }),
        ),
        Effect.exit(
          provideSdk(getFile({ id: -1 }), () => emptyResponse(), {
            accessToken: "token-123",
          }),
        ),
      ]);

      expect(negativeIdFailures.map((exit) => expectFailure<unknown>(exit))).toEqual([
        expect.any(PutioValidationError),
        expect.any(PutioValidationError),
      ]);
    }),
  );

  it.effect("rejects invalid folder sort settings before transport", () =>
    expectInvalidInputs(
      [
        setFileSort({ fileId: -1, sortBy: "NAME_ASC" }),
        // @ts-expect-error JavaScript callers can still supply unknown sort values.
        setFileSort({ fileId: 1, sortBy: "INVALID" }),
      ],
      { accessToken: "token-123" },
    ),
  );

  it("builds direct access URLs", () => {
    expect(
      buildFileApiDownloadUrl("https://api.put.io", 42, {
        name: "hello world.mp4",
        downloadToken: "token-123",
        useTunnel: false,
      }),
    ).toBe(
      "https://api.put.io/v2/files/42/download/hello%20world.mp4?notunnel=1&oauth_token=token-123",
    );

    expect(
      buildFileApiContentUrl("https://api.put.io", 42, {
        downloadToken: "token-123",
      }),
    ).toBe("https://api.put.io/v2/files/42/stream?oauth_token=token-123");

    expect(
      buildFileApiMp4DownloadUrl("https://api.put.io", 42, {
        convert: true,
        name: "hello world.mp4",
        downloadToken: "token-123",
        useTunnel: false,
      }),
    ).toBe(
      "https://api.put.io/v2/files/42/mp4/download/hello%20world.mp4?notunnel=1&convert=1&oauth_token=token-123",
    );

    expect(
      buildFileHlsStreamUrl("https://api.put.io", 42, {
        maxSubtitleCount: 2,
        downloadToken: "token-123",
        playOriginal: false,
        subtitleLanguages: ["en", "tr"],
      }),
    ).toBe(
      "https://api.put.io/v2/files/42/hls/media.m3u8?max_subtitle_count=2&oauth_token=token-123&original=0&subtitle_languages=en%2Ctr",
    );

    expect(
      buildFileXspfPlaylistUrl("https://api.put.io", 42, {
        downloadToken: "token-123",
      }),
    ).toBe("https://api.put.io/v2/files/42/xspf?oauth_token=token-123");
  });

  it.effect("builds config-backed direct access URLs", () =>
    Effect.gen(function* () {
      const configBackedUrls = yield* Effect.all([
        provideConfig(getApiDownloadUrl(42, { downloadToken }), accessTokenConfig),
        provideConfig(getApiContentUrl(42, { downloadToken, useTunnel: false }), accessTokenConfig),
        provideConfig(
          getApiMp4DownloadUrl(42, { convert: true, downloadToken }),
          accessTokenConfig,
        ),
        provideConfig(getHlsStreamUrl(42, { downloadToken }), accessTokenConfig),
        provideConfig(getXspfPlaylistUrl(42, { downloadToken }), accessTokenConfig),
      ]);

      expect(configBackedUrls).toEqual([
        "https://api.put.io/v2/files/42/download?oauth_token=download-123",
        "https://api.put.io/v2/files/42/stream?notunnel=1&oauth_token=download-123",
        "https://api.put.io/v2/files/42/mp4/download?convert=1&oauth_token=download-123",
        "https://api.put.io/v2/files/42/hls/media.m3u8?oauth_token=download-123",
        "https://api.put.io/v2/files/42/xspf?oauth_token=download-123",
      ]);
    }),
  );

  it.effect("builds upload requests from configuration", () =>
    Effect.gen(function* () {
      const uploadRequest = yield* provideConfig(
        createFileUploadRequest({
          file: new Blob(["hello"], { type: "text/plain" }),
          fileName: "hello.txt",
          parentId: 7,
        }),
        {
          accessToken: "token-123",
          uploadBaseUrl: "https://upload.put.io",
        },
      );

      expect(uploadRequest.method).toBe("POST");
      expect(uploadRequest.url).toBe("https://upload.put.io/v2/files/upload");
      expect(uploadRequest.headers).toEqual({
        Authorization: "Token token-123",
      });
      expect(uploadRequest.body.get("filename")).toBe("hello.txt");
      expect(uploadRequest.body.get("parent_id")).toBe("7");
    }),
  );

  it.effect("rejects invalid config-backed direct access URL inputs", () =>
    Effect.gen(function* () {
      const missingDownloadToken = yield* Effect.all([
        // @ts-expect-error JavaScript callers can omit the download token.
        Effect.exit(provideConfig(getApiDownloadUrl(42, {}), accessTokenConfig)),
        // @ts-expect-error JavaScript callers can omit the download token.
        Effect.exit(provideConfig(getApiContentUrl(42, {}), accessTokenConfig)),
        Effect.exit(
          // @ts-expect-error JavaScript callers can omit the download token.
          provideConfig(getApiMp4DownloadUrl(42, { convert: true }), accessTokenConfig),
        ),
        // @ts-expect-error JavaScript callers can omit the download token.
        Effect.exit(provideConfig(getHlsStreamUrl(42, {}), accessTokenConfig)),
        // @ts-expect-error JavaScript callers can omit the download token.
        Effect.exit(provideConfig(getXspfPlaylistUrl(42, {}), accessTokenConfig)),
      ]);

      for (const exit of missingDownloadToken) {
        expect(Exit.isSuccess(exit) ? exit.value : "").not.toContain("token-123");
        expect(expectFailure(exit)).toBeInstanceOf(PutioValidationError);
      }

      const invalidDirectAccess = yield* Effect.all([
        Effect.exit(
          provideConfig(getApiDownloadUrl(0, { downloadToken }), {
            accessToken: "token-123",
          }),
        ),
        Effect.exit(
          provideConfig(getApiDownloadUrl(42, { downloadToken, name: "" }), {
            accessToken: "token-123",
          }),
        ),
        Effect.exit(
          provideConfig(getApiContentUrl(0, { downloadToken }), { accessToken: "token-123" }),
        ),
        Effect.exit(
          provideConfig(
            // @ts-expect-error JavaScript callers can supply invalid boolean options.
            getApiContentUrl(42, { downloadToken, useTunnel: "yes" }),
            { accessToken: "token-123" },
          ),
        ),
        Effect.exit(
          provideConfig(
            // @ts-expect-error JavaScript callers can supply null options.
            getApiContentUrl(42, null),
            { accessToken: "token-123" },
          ),
        ),
        Effect.exit(
          provideConfig(
            // @ts-expect-error JavaScript callers can supply excess option properties.
            getApiContentUrl(42, { downloadToken, unexpected: true }),
            { accessToken: "token-123" },
          ),
        ),
        Effect.exit(
          provideConfig(getApiMp4DownloadUrl(0, { downloadToken }), {
            accessToken: "token-123",
          }),
        ),
        Effect.exit(
          provideConfig(
            // @ts-expect-error JavaScript callers can supply invalid boolean options.
            getApiMp4DownloadUrl(42, { convert: "yes", downloadToken }),
            { accessToken: "token-123" },
          ),
        ),
        Effect.exit(
          provideConfig(getHlsStreamUrl(42, { downloadToken, maxSubtitleCount: 0 }), {
            accessToken: "token-123",
          }),
        ),
        Effect.exit(
          provideConfig(getHlsStreamUrl(42, { downloadToken, subtitleLanguages: [] }), {
            accessToken: "token-123",
          }),
        ),
        Effect.exit(
          provideConfig(getHlsStreamUrl(42, { downloadToken: "" }), {
            accessToken: "token-123",
          }),
        ),
        Effect.exit(
          provideConfig(getXspfPlaylistUrl(0, { downloadToken }), {
            accessToken: "token-123",
          }),
        ),
        Effect.exit(
          provideConfig(getXspfPlaylistUrl(42, { downloadToken: "" }), {
            accessToken: "token-123",
          }),
        ),
      ]);

      for (const exit of invalidDirectAccess) {
        expect(expectFailure<unknown>(exit)).toBeInstanceOf(PutioValidationError);
      }
    }),
  );

  it.effect("reads a file and the root folder", () =>
    Effect.gen(function* () {
      expect(
        yield* provideSdk(
          getFile({
            id: 9,
          }),
          () =>
            jsonResponse({
              file: baseFile,
              status: "OK",
            }),
          { accessToken: "token-123" },
        ),
      ).toMatchObject({ id: 9 });

      expect(
        yield* provideSdk(
          getFile({ id: 0 }),
          (request) => {
            expect(request.method).toBe("GET");
            expect(request.url).toBe("https://api.put.io/v2/files/0");

            return jsonResponse({
              file: { ...baseFile, id: 0, name: "Root" },
              status: "OK",
            });
          },
          { accessToken: "token-123" },
        ),
      ).toMatchObject({ id: 0, name: "Root" });
    }),
  );

  it.effect("decodes requested video metadata and playback issues", () =>
    Effect.gen(function* () {
      const file = yield* provideSdk(
        getFile({
          id: 9,
          query: {
            codecs: 1,
            media_info: 1,
            mp4_status: 1,
            mp4_stream_url: 1,
            stream_url: 1,
            video_metadata: 1,
          },
        }),
        (request) => {
          expect(request.url).toBe(
            "https://api.put.io/v2/files/9?codecs=1&media_info=1&mp4_status=1&mp4_stream_url=1&stream_url=1&video_metadata=1",
          );

          return jsonResponse({
            file: {
              ...baseFile,
              content_type_and_codecs: "video/mp4; codecs=avc1",
              media_info: {
                format: {
                  bit_rate: 1000,
                  duration: 20,
                  name: "mp4",
                },
                mime_type: "video/mp4",
                streams: [{ codec_name: "h264", codec_type: "video", height: 720, width: 1280 }],
              },
              mp4_size: 2048,
              mp4_stream_url: "https://api.put.io/mp4.m3u8",
              need_convert: false,
              stream_url: "https://api.put.io/stream.m3u8",
              video_metadata: {
                aspect_ratio: 1.77,
                duration: 20,
                height: 720,
                width: 1280,
              },
            },
            status: "OK",
          });
        },
        { accessToken: "token-123" },
      );

      expect(file).toMatchObject({
        is_mp4_available: true,
        mp4_stream_url: "https://api.put.io/mp4.m3u8",
        stream_url: "https://api.put.io/stream.m3u8",
      });

      const matroska = yield* provideSdk(
        getFile({ id: 10, query: { media_info: 1 } }),
        () =>
          jsonResponse({
            file: {
              ...baseFile,
              id: 10,
              media_info: {
                format: { bit_rate: 4_832_574, duration: 10_571.008, name: "matroska" },
                mime_type: "video/x-matroska",
                playback_issues: ["malformed_sei"],
                streams: [
                  {
                    codec_name: "hevc",
                    codec_type: "video",
                    height: 804,
                    level: 123,
                    profile: "Main 10",
                    rfc6381_codec: null,
                    width: 1920,
                  },
                  { channels: 6, codec_name: "eac3", codec_type: "audio", rfc6381_codec: null },
                  { codec_name: "subrip", codec_type: "subtitle", rfc6381_codec: null },
                ],
              },
            },
            status: "OK",
          }),
        { accessToken: "token-123" },
      );

      expect(matroska.media_info?.playback_issues).toEqual(["malformed_sei"]);
      expect(matroska.media_info?.streams?.[0]?.rfc6381_codec).toBeNull();
      expect(file.content_type_and_codecs).toContain("codecs");
      expect(file.media_info?.mime_type).toBe("video/mp4");
      expect(file.video_metadata?.width).toBe(1280);
    }),
  );

  it.effect("reports requested fields missing from a file response", () =>
    Effect.gen(function* () {
      const validationExit = yield* Effect.exit(
        provideSdk(
          getFile({
            id: 9,
            query: {
              stream_url: 1,
            },
          }),
          () =>
            jsonResponse({
              file: baseFile,
              status: "OK",
            }),
          { accessToken: "token-123" },
        ),
      );

      const validationError = expectFailure(validationExit);
      expect(validationError).toBeInstanceOf(PutioContractError);
      expect(validationError).toMatchObject({
        missingField: "stream_url",
      });

      for (const [query, expectedField, file] of [
        [{ media_metadata: 1 }, "media_metadata", baseFile],
        [{ codecs: 1 }, "content_type_and_codecs", baseFile],
        [{ media_info: 1 }, "media_info", baseFile],
        [{ mp4_status: 1 }, "mp4_size", baseFile],
        [{ mp4_stream_url: 1 }, "need_convert", { ...baseFile, mp4_size: null }],
        [
          { mp4_stream_url: 1 },
          "mp4_stream_url",
          { ...baseFile, is_mp4_available: true, mp4_size: 1, need_convert: false },
        ],
        [{ video_metadata: 1 }, "video_metadata", baseFile],
      ] as const) {
        const missingExit = yield* Effect.exit(
          provideSdk(
            getFile({
              id: 9,
              query,
            }),
            () =>
              jsonResponse({
                file,
                status: "OK",
              }),
            { accessToken: "token-123" },
          ),
        );

        expect(expectFailure(missingExit)).toBeInstanceOf(PutioContractError);
        expect(expectFailure(missingExit)).toMatchObject({
          missingField: expectedField,
        });
      }
    }),
  );

  it.effect("lists folder contents and files shared with the user", () =>
    Effect.gen(function* () {
      const listResponse = yield* provideSdk(
        queryFiles(5, {
          per_page: 2,
          sort_by: "NAME_ASC",
        }),
        (request) => {
          expect(request.method).toBe("GET");
          expect(request.url).toBe(
            "https://api.put.io/v2/files/list?per_page=2&sort_by=NAME_ASC&parent_id=5",
          );

          return jsonResponse({
            breadcrumbs: [[0, "Root"]],
            cursor: "cursor-1",
            files: [baseFile],
            parent: baseFile,
            status: "OK",
            total: 1,
          });
        },
        { accessToken: "token-123" },
      );

      expect(listResponse.files).toHaveLength(1);

      const sharedWithYou = yield* provideSdk(
        queryFiles("friends", { total: 1 }),
        (request) => {
          expect(request.url).toBe(
            "https://api.put.io/v2/files/list/items-shared-with-you?total=1",
          );

          return jsonResponse({
            cursor: null,
            files: [baseFile],
            parent: null,
            status: "OK",
            total: 1,
          });
        },
        { accessToken: "token-123" },
      );

      expect(sharedWithYou.total).toBe(1);
    }),
  );

  const searchPage = { cursor: "next", files: [baseFile, { ...baseFile, id: 3 }], total: 7 };
  const folderPage = { ...searchPage, parent: null };

  itPreservesPage("queryFiles", queryFiles(5, { per_page: 2, total: 1 }), folderPage);
  itPreservesPage("continueFiles", continueFiles("previous", { per_page: 2 }), folderPage);
  itPreservesPage("searchFiles", searchFiles({ query: "sdk", per_page: 2 }), searchPage);
  itPreservesPage("continueSearch", continueSearch("previous", { per_page: 2 }), searchPage);

  it.effect("continues a file listing", () =>
    Effect.gen(function* () {
      expect(
        yield* provideSdk(
          continueFiles("cursor-1", { per_page: 3 }),
          (request) => {
            expect(request.method).toBe("POST");
            expect(request.url).toBe("https://api.put.io/v2/files/list/continue?per_page=3");
            expect(getFormBody(request).get("cursor")).toBe("cursor-1");

            return jsonResponse({
              cursor: null,
              files: [baseFile],
              parent: baseFile,
              status: "OK",
              total: 1,
            });
          },
          { accessToken: "token-123" },
        ),
      ).toMatchObject({ cursor: null, files: [expect.objectContaining({ id: 9 })] });
    }),
  );

  it.effect("searches files and rejects an invalid query", () =>
    Effect.gen(function* () {
      expect(
        yield* provideSdk(
          searchFiles({
            per_page: 25,
            query: "sdk",
          }),
          (request) => {
            expect(request.method).toBe("GET");
            expect(request.url).toBe("https://api.put.io/v2/files/search?per_page=25&query=sdk");

            return jsonResponse({
              cursor: "cursor-2",
              files: [baseFile],
              status: "OK",
              total: 1,
            });
          },
          { accessToken: "token-123" },
        ),
      ).toMatchObject({ total: 1 });

      const invalidSearch = yield* Effect.exit(
        provideSdk(
          searchFiles({
            per_page: 0,
            query: "sdk",
          }),
          () => {
            throw new Error("invalid search input must fail before transport");
          },
          { accessToken: "token-123" },
        ),
      );

      expect(expectFailure(invalidSearch)).toBeInstanceOf(PutioValidationError);
    }),
  );

  it.effect("continues a file search", () =>
    Effect.gen(function* () {
      expect(
        yield* provideSdk(
          continueSearch("cursor-2", { per_page: 5 }),
          (request) => {
            expect(request.method).toBe("POST");
            expect(request.url).toBe("https://api.put.io/v2/files/search/continue?per_page=5");
            expect(getFormBody(request).get("cursor")).toBe("cursor-2");

            return jsonResponse({
              cursor: null,
              files: [baseFile],
              status: "OK",
              total: 1,
            });
          },
          { accessToken: "token-123" },
        ),
      ).toMatchObject({ cursor: null, files: [expect.objectContaining({ id: 9 })] });
    }),
  );

  it.effect("names continue failures after the continue operation", () =>
    Effect.gen(function* () {
      const failures = {
        continue: yield* badCursorFailure(continueFiles("cursor-2")),
        continueSearch: yield* badCursorFailure(continueSearch("cursor-2")),
      };

      for (const [operation, failure] of Object.entries(failures)) {
        expect(failure).toBeInstanceOf(PutioOperationError);
        expect(failure).toMatchObject({ domain: "files", operation, status: 400 });
      }
    }),
  );

  it.effect("requires the breadcrumbs a file list asked for", () =>
    Effect.gen(function* () {
      const listing = { cursor: null, files: [baseFile], parent: baseFile, status: "OK", total: 1 };

      const withBreadcrumbs = yield* provideSdk(
        queryFiles(5, { breadcrumbs: 1 }),
        (request) => {
          expect(request.url).toBe("https://api.put.io/v2/files/list?breadcrumbs=1&parent_id=5");

          return jsonResponse({ ...listing, breadcrumbs: [[0, "Your Files"]] });
        },
        { accessToken: "token-123" },
      );

      expectTypeOf(withBreadcrumbs.breadcrumbs).toEqualTypeOf<ReadonlyArray<FileBreadcrumb>>();
      expect(withBreadcrumbs.breadcrumbs).toEqual([[0, "Your Files"]]);

      const withoutBreadcrumbs = yield* provideSdk(
        queryFiles(5, { per_page: 2 }),
        () => jsonResponse(listing),
        { accessToken: "token-123" },
      );

      expectTypeOf(withoutBreadcrumbs.breadcrumbs).toEqualTypeOf<
        ReadonlyArray<FileBreadcrumb> | undefined
      >();
      expect(withoutBreadcrumbs.breadcrumbs).toBeUndefined();

      const widenedQuery: FilesListQuery = { breadcrumbs: 1 };

      expectTypeOf(queryFiles(5, widenedQuery)).toEqualTypeOf(queryFiles(5));

      for (const parent of [5, "friends"] as const) {
        const exit = yield* Effect.exit(
          provideSdk(queryFiles(parent, { breadcrumbs: 1 }), () => jsonResponse(listing), {
            accessToken: "token-123",
          }),
        );

        expect(expectFailure(exit)).toBeInstanceOf(PutioContractError);
        expect(expectFailure(exit)).toMatchObject({
          missingField: "breadcrumbs",
        });
      }
    }),
  );

  it.effect("creates folders", () =>
    Effect.gen(function* () {
      expect(
        yield* provideSdk(
          createFolder({
            name: "SDK",
            parent_id: 0,
          }),
          (request) => {
            expectRoute(request, "POST", "/v2/files/create-folder");

            const body = getFormBody(request);
            expect(body.get("name")).toBe("SDK");
            expect(body.get("parent_id")).toBe("0");

            return jsonResponse({
              file: {
                ...baseFile,
                file_type: "FOLDER",
                id: 10,
                name: "SDK",
              },
              status: "OK",
            });
          },
          { accessToken: "token-123" },
        ),
      ).toMatchObject({ id: 10, name: "SDK" });
    }),
  );

  it.effect("renames files", () =>
    Effect.gen(function* () {
      expect(
        yield* provideSdk(
          renameFile({
            file_id: 9,
            name: "Renamed",
          }),
          (request) => {
            expectRoute(request, "POST", "/v2/files/rename");

            const body = getFormBody(request);
            expect(body.get("file_id")).toBe("9");
            expect(body.get("name")).toBe("Renamed");

            return jsonResponse({ status: "OK" });
          },
          { accessToken: "token-123" },
        ),
      ).toEqual({ status: "OK" });
    }),
  );

  it.effect("deletes files and selections", () =>
    Effect.gen(function* () {
      expect(
        yield* provideSdk(
          deleteFiles([9, 10], {
            ignoreFileOwner: true,
            partialDelete: true,
            skipTrash: true,
          }),
          (request) => {
            expect(request.method).toBe("POST");
            expect(request.url).toBe(
              "https://api.put.io/v2/files/delete?partial_delete=true&skip_nonexistents=true&skip_owner_check=true&skip_trash=true",
            );
            expect(getFormBody(request).get("file_ids")).toBe("9,10");

            return jsonResponse({
              cursor: null,
              skipped: 0,
              status: "OK",
            });
          },
          { accessToken: "token-123" },
        ),
      ).toMatchObject({ skipped: 0 });

      expect(
        yield* provideSdk(
          deleteFileSelection(
            {
              cursor: "cursor-1",
              excludeIds: [11],
            },
            {
              partialDelete: true,
            },
          ),
          (request) => {
            expect(request.method).toBe("POST");
            expect(request.url).toBe(
              "https://api.put.io/v2/files/delete?partial_delete=true&skip_nonexistents=true",
            );
            const body = getFormBody(request);
            expect(body.get("cursor")).toBe("cursor-1");
            expect(body.get("exclude_ids")).toBe("11");

            return jsonResponse({
              cursor: null,
              skipped: 1,
              status: "OK",
            });
          },
          { accessToken: "token-123" },
        ),
      ).toMatchObject({ skipped: 1 });
    }),
  );

  it.effect.each([
    { selection: "IDs", call: deleteFiles([9, 10, 11], { partialDelete: true }) },
    {
      selection: "a cursor",
      call: deleteFileSelection({ cursor: "cursor-1" }, { partialDelete: true }),
    },
  ])("preserves the skipped count and cursor after deleting by $selection", ({ call }) =>
    Effect.gen(function* () {
      const result = yield* provideSdk(
        call,
        jsonRoute("POST", "/v2/files/delete", { cursor: "cursor-2", skipped: 2, status: "OK" }),
        { accessToken: "token-123" },
      );

      expect(result).toMatchObject({ cursor: "cursor-2", skipped: 2 });
    }),
  );

  it.effect("moves files and selections", () =>
    Effect.gen(function* () {
      expect(
        yield* provideSdk(
          moveFiles([9, 10], 7),
          (request) => {
            expectRoute(request, "POST", "/v2/files/move");

            const body = getFormBody(request);
            expect(body.get("file_ids")).toBe("9,10");
            expect(body.get("parent_id")).toBe("7");

            return jsonResponse({
              errors: [],
              status: "OK",
            });
          },
          { accessToken: "token-123" },
        ),
      ).toEqual([]);

      expect(
        yield* provideSdk(
          moveFileSelection(
            {
              cursor: "cursor-1",
              ids: [9],
            },
            0,
          ),
          (request) => {
            expectRoute(request, "POST", "/v2/files/move");

            const body = getFormBody(request);
            expect(body.get("cursor")).toBe("cursor-1");
            expect(body.get("file_ids")).toBe("9");
            expect(body.get("parent_id")).toBe("0");

            return jsonResponse({
              errors: [],
              status: "OK",
            });
          },
          { accessToken: "token-123" },
        ),
      ).toEqual([]);
    }),
  );

  it.effect.each([
    { selection: "IDs", call: moveFiles([9, 10, 11], 7) },
    { selection: "a cursor", call: moveFileSelection({ cursor: "cursor-1" }, 7) },
  ])("keeps each move error with its file when moving by $selection", ({ call }) =>
    Effect.gen(function* () {
      const errors = [
        { id: 10, name: "report.pdf", error_type: "NAME_ALREADY_EXIST", status_code: 400 },
        { id: 11, name: null, error_type: "FileNotFound", status_code: 404 },
      ];

      const result = yield* provideSdk(
        call,
        jsonRoute("POST", "/v2/files/move", { errors, status: "OK" }),
        { accessToken: "token-123" },
      );

      expect(result).toEqual(errors);
    }),
  );

  it.effect("rejects invalid file mutation inputs before transport", () =>
    Effect.gen(function* () {
      yield* expectInvalidInputs(
        [
          createFolder({}),
          createFolder({ name: "", parent_id: -1 }),
          createFolder({ name: "SDK", parent_id: -1 }),
          renameFile({ file_id: 0, name: "" }),
          renameFile({ file_id: 0, name: "Renamed" }),
          renameFile({ file_id: 9, name: "" }),
          deleteFiles([]),
          deleteFiles([0]),
          // @ts-expect-error JavaScript callers can omit the required selection.
          deleteFileSelection({}),
          moveFiles([], -1),
          moveFiles([], 0),
          moveFiles([9], -1),
          // @ts-expect-error JavaScript callers can omit the required selection.
          moveFileSelection({}, 0),
          setStartFrom({ file_id: 0, time: -1 }),
          setStartFrom({ file_id: 0, time: 12.5 }),
          setStartFrom({ file_id: 9, time: -1 }),
          files.resetStartFrom(0),
          files.convertToMp4(0),
          files.deleteMp4(0),
          files.putMp4ToMyFiles(0),
          convertFilesToMp4([]),
          // @ts-expect-error JavaScript callers can omit the required selection.
          convertFileSelectionToMp4({}),
          // @ts-expect-error JavaScript callers can omit the required selection.
          setFilesWatchStatus({ watched: true }),
          extractFiles({ ids: [9], password: "" }),
          deleteFileExtraction(0),
          uploadFile({
            file: new Blob(["hello"]),
            fileName: "",
            parentId: -1,
          }),
          uploadFile({ file: new Blob(["hello"]), fileName: "" }),
          uploadFile({ file: new Blob(["hello"]), parentId: -1 }),
          uploadFile(
            { file: new Blob(["hello"]) },
            {
              oauthToken: "",
            },
          ),
        ],
        { accessToken: "token-123" },
      );

      const descriptorFailure = expectFailure(
        yield* Effect.exit(
          provideConfig(
            createFileUploadRequest({
              file: new Blob(["hello"]),
              fileName: "",
            }),
            { accessToken: "token-123" },
          ),
        ),
      );

      expect(descriptorFailure).toBeInstanceOf(PutioValidationError);
    }),
  );

  it.effect("rejects invalid file read inputs before transport", () =>
    expectInvalidInputs(
      [
        queryFiles(-1),
        // @ts-expect-error JavaScript callers can supply excess query properties.
        queryFiles(0, { unexpected: true }),
        continueFiles(""),
        continueFiles("cursor", { per_page: 0 }),
        // @ts-expect-error JavaScript callers can supply non-numeric file IDs.
        getFile({ id: "1/../../account/info" }),
        // @ts-expect-error JavaScript callers can supply null query values.
        getFile({ id: 9, query: null }),
        continueSearch(""),
        continueSearch("cursor", { per_page: 0 }),
        getStartFrom(0),
        getDownloadUrl(0),
        listFileSubtitles(0),
        listFileSubtitles(9, { languages: [] }),
        getMp4Status(0),
        findNextFile(0, "VIDEO"),
        // @ts-expect-error JavaScript callers can supply unknown file types.
        findNextFile(9, "MOVIE"),
        findNextVideo(0),
      ],
      { accessToken: "token-123" },
    ),
  );

  it.effect.each([
    { method: "GET", call: getMp4Status(9) },
    { method: "POST", call: files.convertToMp4(9) },
  ])(
    "distinguishes a failed MP4 conversion from an unknown status on $method",
    ({ method, call }) =>
      Effect.gen(function* () {
        const options = { accessToken: "token-123" };

        const failed = yield* provideSdk(
          call,
          (request) => {
            expect(request.method).toBe(method);
            expect(request.url).toBe("https://api.put.io/v2/files/9/mp4");

            return jsonResponse({ mp4: { id: 9, status: "ERROR" }, status: "OK" });
          },
          options,
        );

        expect(failed).toEqual({ id: 9, status: "ERROR" });

        const unknownStatus = yield* Effect.exit(
          provideSdk(
            call,
            () => jsonResponse({ mp4: { id: 9, status: "UNKNOWN" }, status: "OK" }),
            options,
          ),
        );

        expect(expectFailure(unknownStatus)).toBeInstanceOf(PutioContractError);
      }),
  );

  it.effect("reads the saved playback position", () =>
    Effect.gen(function* () {
      expect(
        yield* provideSdk(
          getStartFrom(9),
          jsonRoute("GET", "/v2/files/9/start-from", { start_from: 42, status: "OK" }),
          { accessToken: "token-123" },
        ),
      ).toBe(42);
    }),
  );

  it.effect("gets a file download URL", () =>
    Effect.gen(function* () {
      expect(
        yield* provideSdk(
          getDownloadUrl(9),
          jsonRoute("GET", "/v2/files/9/url", {
            status: "OK",
            url: "https://download.put.io/file",
          }),
          { accessToken: "token-123" },
        ),
      ).toBe("https://download.put.io/file");
    }),
  );

  it.effect("lists file subtitles", () =>
    Effect.gen(function* () {
      expect(
        yield* provideSdk(
          listFileSubtitles(9, {
            languages: ["en", "tr"],
          }),
          (request) => {
            expect(request.method).toBe("GET");
            expect(request.url).toBe("https://api.put.io/v2/files/9/subtitles?languages=en%2Ctr");

            return jsonResponse({
              default: "en",
              subtitles: [
                {
                  format: "srt",
                  key: "sub-1",
                  language: "English",
                  language_code: "en",
                  name: "English",
                  source: "opensubtitles",
                  url: "https://api.put.io/subtitles/1",
                },
              ],
            });
          },
          { accessToken: "token-123" },
        ),
      ).toMatchObject({ default: "en", subtitles: [expect.any(Object)] });
    }),
  );

  it.effect("saves a fractional playback position", () =>
    Effect.gen(function* () {
      expect(
        yield* provideSdk(
          setStartFrom({
            file_id: 9,
            time: 12.5,
          }),
          (request) => {
            expect(request.method).toBe("POST");
            expect(request.url).toBe("https://api.put.io/v2/files/9/start-from");
            expect(getFormBody(request).get("time")).toBe("12.5");

            return jsonResponse({ status: "OK" });
          },
          { accessToken: "token-123" },
        ),
      ).toEqual({ status: "OK" });
    }),
  );

  it.effect("resets the saved playback position", () =>
    Effect.gen(function* () {
      expect(
        yield* provideSdk(
          files.resetStartFrom(9),
          (request) => {
            expect(request.method).toBe("POST");
            expect(request.url).toBe("https://api.put.io/v2/files/9/start-from/delete");

            return jsonResponse({ status: "OK" });
          },
          {
            accessToken: "token-123",
          },
        ),
      ).toEqual({ status: "OK" });
    }),
  );

  it.effect("reads queued and active MP4 conversion status", () =>
    Effect.gen(function* () {
      expect(
        yield* provideSdk(
          getMp4Status(9),
          () =>
            jsonResponse({ mp4: { id: 9, percent_done: 25, status: "CONVERTING" }, status: "OK" }),
          { accessToken: "token-123" },
        ),
      ).toMatchObject({ status: "CONVERTING" });

      expect(
        yield* provideSdk(
          getMp4Status(9),
          () => jsonResponse({ mp4: { id: 9, status: "IN_QUEUE" }, status: "OK" }),
          { accessToken: "token-123" },
        ),
      ).toEqual({ id: 9, status: "IN_QUEUE" });
    }),
  );

  it.effect("reports an unavailable MP4 when starting a conversion", () =>
    Effect.gen(function* () {
      expect(
        yield* provideSdk(
          files.convertToMp4(9),
          () => jsonResponse({ mp4: { id: 9, status: "NOT_AVAILABLE" }, status: "OK" }),
          { accessToken: "token-123" },
        ),
      ).toMatchObject({ status: "NOT_AVAILABLE" });
    }),
  );

  it.effect("deletes a converted MP4", () =>
    provideSdk(
      files.deleteMp4(9),
      (request) => {
        expect(request.method).toBe("DELETE");
        expect(new URL(request.url).pathname).toBe("/v2/files/9/mp4");

        return emptyResponse({ status: 200 });
      },
      { accessToken: "token-123" },
    ),
  );

  it.effect("saves the converted MP4 to My Files", () =>
    provideSdk(
      files.putMp4ToMyFiles(9),
      (request) => {
        expect(request.method).toBe("GET");
        expect(new URL(request.url).pathname).toBe("/v2/files/9/put-mp4-to-my-folders");

        return emptyResponse({ status: 200 });
      },
      { accessToken: "token-123" },
    ),
  );

  it.effect("converts file IDs and cursor selections to MP4", () =>
    Effect.gen(function* () {
      expect(
        yield* provideSdk(
          convertFilesToMp4([9, 10]),
          (request) => {
            expectRoute(request, "POST", "/v2/files/convert_mp4");

            expect(getFormBody(request).get("file_ids")).toBe("9,10");

            return jsonResponse({ count: 2, status: "OK" });
          },
          { accessToken: "token-123" },
        ),
      ).toBe(2);

      expect(
        yield* provideSdk(
          convertFileSelectionToMp4({
            cursor: "cursor-1",
            ids: [9],
          }),
          (request) => {
            expectRoute(request, "POST", "/v2/files/convert_mp4");

            const body = getFormBody(request);
            expect(body.get("cursor")).toBe("cursor-1");
            expect(body.get("file_ids")).toBe("9");

            return jsonResponse({ count: 1, status: "OK" });
          },
          { accessToken: "token-123" },
        ),
      ).toBe(1);
    }),
  );

  it.effect("lists active MP4 conversions", () =>
    Effect.gen(function* () {
      expect(
        yield* provideSdk(
          listActiveMp4Conversions(),
          jsonRoute("GET", "/v2/mp4/queue", {
            mp4s: [{ id: 9, name: "SDK File", percent_done: 50, status: "CONVERTING" }],
          }),
          { accessToken: "token-123" },
        ),
      ).toHaveLength(1);
    }),
  );

  it.effect("sets file watch status", () =>
    Effect.gen(function* () {
      yield* provideSdk(
        setFilesWatchStatus({
          cursor: "cursor-1",
          ids: [9],
          watched: true,
        }),
        (request) => {
          expectRoute(request, "POST", "/v2/files/watch-status");

          const body = getFormBody(request);
          expect(body.get("cursor")).toBe("cursor-1");
          expect(body.get("file_ids")).toBe("9");
          expect(body.get("watched")).toBe("true");

          return emptyResponse({ status: 200 });
        },
        { accessToken: "token-123" },
      );

      yield* provideSdk(
        setFilesWatchStatus({
          ids: [9],
          watched: false,
        }),
        (request) => {
          const body = getFormBody(request);
          expect(body.get("file_ids")).toBe("9");
          expect(body.get("watched")).toBe("");

          return emptyResponse({ status: 200 });
        },
        { accessToken: "token-123" },
      );
    }),
  );

  it.effect("starts extraction with the file IDs and password", () =>
    Effect.gen(function* () {
      expect(
        yield* provideSdk(
          extractFiles({
            ids: [9],
            password: "secret",
          }),
          (request) => {
            expectRoute(request, "POST", "/v2/files/extract");

            const body = getFormBody(request);
            expect(body.get("user_file_ids")).toBe("9");
            expect(body.get("password")).toBe("secret");

            return jsonResponse({
              extractions: [
                {
                  files: [9],
                  id: 1,
                  message: null,
                  name: "SDK Archive",
                  num_parts: 1,
                  status: "NEW",
                },
              ],
              status: "OK",
            });
          },
          { accessToken: "token-123" },
        ),
      ).toHaveLength(1);
    }),
  );

  it.effect("lists file extractions", () =>
    Effect.gen(function* () {
      expect(
        yield* provideSdk(
          listFileExtractions(),
          jsonRoute("GET", "/v2/files/extract", {
            extractions: [
              {
                files: [9],
                id: 1,
                message: null,
                name: "SDK Archive",
                num_parts: 1,
                status: "EXTRACTING",
              },
            ],
            status: "OK",
          }),
          { accessToken: "token-123" },
        ),
      ).toHaveLength(1);
    }),
  );

  it.effect("deletes a file extraction", () =>
    provideSdk(
      deleteFileExtraction(1),
      (request) => {
        expect(request.method).toBe("DELETE");
        expect(new URL(request.url).pathname).toBe("/v2/files/extract/1");

        return emptyResponse({ status: 200 });
      },
      { accessToken: "token-123" },
    ),
  );

  it.effect("finds the next file by type", () =>
    Effect.gen(function* () {
      expect(
        yield* provideSdk(
          findNextFile(9, "VIDEO"),
          (request) => {
            expect(request.method).toBe("GET");
            expect(request.url).toBe("https://api.put.io/v2/files/9/next-file?file_type=VIDEO");

            return jsonResponse({
              next_file: { id: 10, name: "Next", parent_id: 0 },
              status: "OK",
            });
          },
          { accessToken: "token-123" },
        ),
      ).toMatchObject({ id: 10 });
    }),
  );

  it.effect("finds the next video", () =>
    Effect.gen(function* () {
      expect(
        yield* provideSdk(
          findNextVideo(9),
          jsonRoute("GET", "/v2/files/9/next-video", {
            next_video: { id: 11, name: "Next Video", parent_id: 0 },
            status: "OK",
          }),
          { accessToken: "token-123" },
        ),
      ).toMatchObject({ id: 11 });
    }),
  );

  it("builds upload form data", () => {
    const uploadFormData = createFileUploadFormData({
      file: new Blob(["hello"], { type: "text/plain" }),
      fileName: "hello.txt",
      parentId: 7,
    });

    expect(uploadFormData.get("filename")).toBe("hello.txt");
    expect(uploadFormData.get("parent_id")).toBe("7");
  });

  it.effect("uploads files and validates upload results", () =>
    Effect.gen(function* () {
      expect(
        yield* provideSdk(
          uploadFile({
            file: new Blob(["hello"], { type: "text/plain" }),
            fileName: "hello.txt",
            parentId: 7,
          }),
          (request) => {
            expect(request.method).toBe("POST");

            const body = getFormDataBody(request);
            expect(request.url).toBe("https://upload.put.io/v2/files/upload");
            expect(request.headers.get("authorization")).toBe("Token token-123");
            expect(body.get("filename")).toBe("hello.txt");
            expect(body.get("parent_id")).toBe("7");

            return jsonResponse({
              file: baseFile,
              status: "OK",
            });
          },
          {
            accessToken: "token-123",
            uploadBaseUrl: "https://upload.put.io",
          },
        ),
      ).toEqual({
        file: baseFile,
        type: "file",
      });

      expect(
        yield* provideSdk(
          uploadFile(
            {
              file: new Blob(["hello"], { type: "text/plain" }),
            },
            {
              oauthToken: "override-token",
            },
          ),
          (request) => {
            expect(request.url).toBe("https://upload.put.io/v2/files/upload");
            expect(request.headers.get("authorization")).toBe("Token override-token");

            return jsonResponse({
              status: "OK",
              transfer: {
                id: 12,
                name: "Queued Upload",
              },
            });
          },
          {
            accessToken: "token-123",
            uploadBaseUrl: "https://upload.put.io",
          },
        ),
      ).toEqual({
        transfer: {
          id: 12,
          name: "Queued Upload",
        },
        type: "transfer",
      });

      const emptyUpload = yield* Effect.exit(
        provideSdk(
          uploadFile({
            file: new Blob(["hello"], { type: "text/plain" }),
          }),
          () =>
            jsonResponse({
              status: "OK",
            }),
          {
            accessToken: "token-123",
            uploadBaseUrl: "https://upload.put.io",
          },
        ),
      );

      expect(expectFailure(emptyUpload)).toBeInstanceOf(PutioContractError);
    }),
  );

  it.effect("fails upload helpers with PutioConfigurationError on a wiped or empty token", () =>
    Effect.gen(function* () {
      const wiped = Redacted.make("wiped-secret");
      Redacted.wipeUnsafe(wiped);

      const failures = yield* Effect.forEach([wiped, Redacted.make("")], (accessToken) =>
        Effect.exit(
          createFileUploadRequest({ file: new Blob(["hello"]) }).pipe(
            Effect.provideService(PutioSdkConfig, {
              ...normalizePutioSdkOptions({}),
              accessToken,
            }),
          ),
        ),
      );

      for (const exit of failures) {
        expect(expectFailure<unknown>(exit)).toBeInstanceOf(PutioConfigurationError);
      }
    }),
  );

  it("keeps the broad file type for an optional or widened file query", () => {
    expectTypeOf<Effect.Success<ReturnType<typeof get>>>().toEqualTypeOf<FileBroad>();
    expectTypeOf<Effect.Success<ReturnType<typeof getChild>>>().toEqualTypeOf<FileBroad>();
    expectTypeOf<Effect.Error<ReturnType<typeof get>>>().toEqualTypeOf<GetFileError>();
    expectTypeOf<Effect.Error<ReturnType<typeof getChild>>>().toEqualTypeOf<GetFileChildError>();
  });
});
