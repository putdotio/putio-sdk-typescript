import { joinCsv } from "../core/forms.js";
import { buildPutioUrl, encodePathSegment } from "../core/url.js";
import type {
  FileApiDownloadUrlOptions,
  FileApiMp4DownloadUrlOptions,
  FileDirectAccessOptions,
  FileHlsStreamUrlOptions,
  FileXspfPlaylistUrlOptions,
} from "./files.js";

const tunnelQuery = (useTunnel?: boolean) =>
  useTunnel === false
    ? {
        notunnel: 1,
      }
    : {};

export const toOriginalFlag = (playOriginal: boolean | undefined) =>
  playOriginal === undefined ? undefined : playOriginal ? 1 : 0;

export const buildFileApiDownloadUrl = (
  baseUrl: string | URL,
  fileId: number,
  options: FileApiDownloadUrlOptions,
): string =>
  buildPutioUrl(
    baseUrl,
    options.name
      ? `/v2/files/${encodePathSegment(fileId)}/download/${encodePathSegment(options.name)}`
      : `/v2/files/${encodePathSegment(fileId)}/download`,
    {
      ...tunnelQuery(options.useTunnel),
      oauth_token: options.downloadToken,
    },
  );

export const buildFileApiContentUrl = (
  baseUrl: string | URL,
  fileId: number,
  options: FileDirectAccessOptions,
): string =>
  buildPutioUrl(baseUrl, `/v2/files/${encodePathSegment(fileId)}/stream`, {
    ...tunnelQuery(options.useTunnel),
    oauth_token: options.downloadToken,
  });

export const buildFileApiMp4DownloadUrl = (
  baseUrl: string | URL,
  fileId: number,
  options: FileApiMp4DownloadUrlOptions,
): string =>
  buildPutioUrl(
    baseUrl,
    options.name
      ? `/v2/files/${encodePathSegment(fileId)}/mp4/download/${encodePathSegment(options.name)}`
      : `/v2/files/${encodePathSegment(fileId)}/mp4/download`,
    {
      ...tunnelQuery(options.useTunnel),
      convert: options.convert ? 1 : undefined,
      oauth_token: options.downloadToken,
    },
  );

export const buildFileHlsStreamUrl = (
  baseUrl: string | URL,
  fileId: number,
  options: FileHlsStreamUrlOptions,
): string =>
  buildPutioUrl(baseUrl, `/v2/files/${encodePathSegment(fileId)}/hls/media.m3u8`, {
    max_subtitle_count: options.maxSubtitleCount,
    oauth_token: options.downloadToken,
    original: toOriginalFlag(options.playOriginal),
    subtitle_languages: joinCsv(options.subtitleLanguages),
  });

export const buildFileXspfPlaylistUrl = (
  baseUrl: string | URL,
  fileId: number,
  options: FileXspfPlaylistUrlOptions,
): string =>
  buildPutioUrl(baseUrl, `/v2/files/${encodePathSegment(fileId)}/xspf`, {
    oauth_token: options.downloadToken,
  });
