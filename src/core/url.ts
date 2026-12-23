import { mapConfigurationError, mapValidationError } from "./errors.js";

export type PutioQueryValue = string | number | boolean | null | undefined;

export type PutioQuery = Readonly<Record<string, PutioQueryValue>>;

export type PutioPathSegment = string | number | boolean;

export const encodePathSegment = (value: PutioPathSegment): string =>
  encodeURIComponent(String(value));

const absoluteUrlPattern = /^(?:[a-z][a-z\d+.-]*:|\/\/)/i;

const dotSegmentPattern = /^(?:\.|%2e){1,2}$/i;

const parserRewrittenPattern = /[\\\p{Cc}]|^ | $/u;

const normalizeApiPath = (path: string): string => {
  if (absoluteUrlPattern.test(path)) {
    throw mapConfigurationError("SDK API request paths must be relative to the configured baseUrl");
  }

  if (parserRewrittenPattern.test(path)) {
    throw mapValidationError(
      "SDK API request paths must not contain backslashes, control characters, or edge spaces",
    );
  }

  const [pathname = ""] = path.split(/[?#]/, 1);

  if (pathname.split("/").some((segment) => dotSegmentPattern.test(segment))) {
    throw mapValidationError("SDK API request paths must not contain dot segments");
  }

  return path.startsWith("/") ? path : `/${path}`;
};

export const buildPutioUrl = (baseUrl: string | URL, path: string, query?: PutioQuery): string => {
  const url = new URL(normalizeApiPath(path), baseUrl);

  if (query) {
    for (const [key, value] of Object.entries(query)) {
      if (value !== undefined && value !== null) {
        url.searchParams.set(key, String(value));
      }
    }
  }

  return url.toString();
};
