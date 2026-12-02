/// <reference lib="esnext.disposable" />

declare global {
  interface SymbolConstructor {
    readonly asyncDispose: unique symbol;
    readonly dispose: unique symbol;
  }

  interface AsyncDisposable {
    [Symbol.asyncDispose](): PromiseLike<void>;
  }

  interface Disposable {
    [Symbol.dispose](): void;
  }
}

import {
  decodePutioErrorEnvelope as internalDecodePutioErrorEnvelope,
  fallbackPutioErrorEnvelope as internalFallbackPutioErrorEnvelope,
  mapConfigurationError as internalMapConfigurationError,
  mapContractError as internalMapContractError,
  mapTransportError as internalMapTransportError,
  mapValidationError as internalMapValidationError,
  parseErrorBody as internalParseErrorBody,
  PutioErrorEnvelopeSchema as internalPutioErrorEnvelopeSchema,
  responseRateLimitHeaders as internalResponseRateLimitHeaders,
  toPutioResponseError as internalToPutioResponseError,
  withOperationErrors as internalWithOperationErrors,
} from "./core/errors.js";

import {
  buildPutioUrl as internalBuildPutioUrl,
  encodePathSegment as internalEncodePathSegment,
  normalizePutioSdkOptions as internalNormalizePutioSdkOptions,
  OkResponseSchema as internalOkResponseSchema,
  requestArrayBuffer as internalRequestArrayBuffer,
  requestJson as internalRequestJson,
  requestText as internalRequestText,
  requestVoid as internalRequestVoid,
  selectJsonField as internalSelectJsonField,
  selectJsonFields as internalSelectJsonFields,
} from "./core/http.js";

import type {
  PutioAuth as internalPutioAuth,
  PutioPathSegment as internalPutioPathSegment,
  PutioQuery as internalPutioQuery,
  PutioQueryValue as internalPutioQueryValue,
} from "./core/http.js";

export * from "./core/client.js";

export * from "./core/defaults.js";

export {
  definePutioOperationErrorSpec,
  isPutioApiError,
  isPutioAuthError,
  isPutioConfigurationError,
  isPutioContractError,
  isPutioErrorEnvelope,
  isPutioOperationError,
  isPutioRateLimitError,
  isPutioTransportError,
  isPutioValidationError,
  PutioApiError,
  PutioAuthError,
  PutioConfigurationError,
  PutioContractError,
  PutioOperationError,
  PutioRateLimitError,
  PutioTransportError,
  PutioValidationError,
} from "./core/errors.js";

export type {
  AnyPutioOperationError,
  PutioApiErrorValue,
  PutioAuthErrorValue,
  PutioConfigurationErrorValue,
  PutioContractErrorValue,
  PutioErrorEnvelope,
  PutioKnownErrorContract,
  PutioKnownOperationErrorContract,
  PutioOperationErrorFromSpec,
  PutioOperationErrorSpec,
  PutioOperationErrorValue,
  PutioOperationFailure,
  PutioRateLimitErrorValue,
  PutioSdkError,
  PutioTransportErrorValue,
  PutioTypedErrorEnvelope,
  PutioUnhandledSdkError,
  PutioValidationErrorValue,
} from "./core/errors.js";

export {
  makePutioFetchClient,
  makePutioFetchLayer,
  PutioHttpClient,
  PutioSdkConfig,
  putioSdkLayer,
  putioSdkLiveLayer,
} from "./core/http.js";

export type {
  PutioHttpClientService,
  PutioHttpRequest,
  PutioHttpResponse,
  PutioSdkContext,
  PutioSdkOptions,
  PutioSdkResolvedConfig,
  PutioSecret,
} from "./core/http.js";

export * from "./domains/account.js";

export * from "./domains/app-specific-passwords.js";

export * from "./domains/auth.js";

export * from "./domains/config.js";

export * from "./domains/download-links.js";

export * from "./domains/events.js";

export * from "./domains/family.js";

export * from "./domains/files.js";

export * from "./domains/friend-invites.js";

export * from "./domains/friends.js";

export * from "./domains/ifttt.js";

export * from "./domains/oauth.js";

export * from "./domains/payment.js";

export * from "./domains/podcast.js";

export * from "./domains/rate-limits.js";

export * from "./domains/rss.js";

export * from "./domains/sharing.js";

export * from "./domains/trash.js";

export * from "./domains/transfers.js";

export * from "./domains/tunnel.js";

export * from "./domains/zips.js";

/** @deprecated Internal SDK helper. It leaves the public API in the next major release. */
export const buildPutioUrl = internalBuildPutioUrl;

/** @deprecated Internal SDK helper. It leaves the public API in the next major release. */
export const decodePutioErrorEnvelope = internalDecodePutioErrorEnvelope;

/** @deprecated Internal SDK helper. It leaves the public API in the next major release. */
export const encodePathSegment = internalEncodePathSegment;

/** @deprecated Internal SDK helper. It leaves the public API in the next major release. */
export const fallbackPutioErrorEnvelope = internalFallbackPutioErrorEnvelope;

/** @deprecated Internal SDK helper. It leaves the public API in the next major release. */
export const mapConfigurationError = internalMapConfigurationError;

/** @deprecated Internal SDK helper. It leaves the public API in the next major release. */
export const mapContractError = internalMapContractError;

/** @deprecated Internal SDK helper. It leaves the public API in the next major release. */
export const mapTransportError = internalMapTransportError;

/** @deprecated Internal SDK helper. It leaves the public API in the next major release. */
export const mapValidationError = internalMapValidationError;

/** @deprecated Internal SDK helper. It leaves the public API in the next major release. */
export const normalizePutioSdkOptions = internalNormalizePutioSdkOptions;

/** @deprecated Internal SDK helper. It leaves the public API in the next major release. */
export const OkResponseSchema = internalOkResponseSchema;

/** @deprecated Internal SDK helper. It leaves the public API in the next major release. */
export const parseErrorBody = internalParseErrorBody;

/** @deprecated Internal SDK helper. It leaves the public API in the next major release. */
export const PutioErrorEnvelopeSchema = internalPutioErrorEnvelopeSchema;

/** @deprecated Internal SDK helper. It leaves the public API in the next major release. */
export const requestArrayBuffer = internalRequestArrayBuffer;

/** @deprecated Internal SDK helper. It leaves the public API in the next major release. */
export const requestJson = internalRequestJson;

/** @deprecated Internal SDK helper. It leaves the public API in the next major release. */
export const requestText = internalRequestText;

/** @deprecated Internal SDK helper. It leaves the public API in the next major release. */
export const requestVoid = internalRequestVoid;

/** @deprecated Internal SDK helper. It leaves the public API in the next major release. */
export const responseRateLimitHeaders = internalResponseRateLimitHeaders;

/** @deprecated Internal SDK helper. It leaves the public API in the next major release. */
export const selectJsonField = internalSelectJsonField;

/** @deprecated Internal SDK helper. It leaves the public API in the next major release. */
export const selectJsonFields = internalSelectJsonFields;

/** @deprecated Internal SDK helper. It leaves the public API in the next major release. */
export const toPutioResponseError = internalToPutioResponseError;

/** @deprecated Internal SDK helper. It leaves the public API in the next major release. */
export const withOperationErrors = internalWithOperationErrors;

/** @deprecated Internal SDK helper. It leaves the public API in the next major release. */
export type PutioAuth = internalPutioAuth;

/** @deprecated Internal SDK helper. It leaves the public API in the next major release. */
export type PutioPathSegment = internalPutioPathSegment;

/** @deprecated Internal SDK helper. It leaves the public API in the next major release. */
export type PutioQuery = internalPutioQuery;

/** @deprecated Internal SDK helper. It leaves the public API in the next major release. */
export type PutioQueryValue = internalPutioQueryValue;
