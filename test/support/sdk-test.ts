import { Cause, Effect, Exit, Layer, Predicate, Schema } from "effect";
import { expect } from "@effect/vitest";

import { PutioValidationError } from "../../src/core/errors.js";
import type { AnyPutioOperationError, PutioSdkError } from "../../src/core/errors.js";
import { makePutioFetchLayer, putioSdkLayer } from "../../src/core/http.js";
import type {
  PutioHttpRequest,
  PutioSdkOptions,
  PutioSdkContext,
  PutioSdkConfig,
} from "../../src/core/http.js";

export type MockRequestHandler = (request: PutioHttpRequest) => Response;

export const expectRoute = (
  request: PutioHttpRequest,
  method: PutioHttpRequest["method"],
  path: string,
) => {
  expect(request.method).toBe(method);
  expect(new URL(request.url).pathname).toBe(path);
};

export const expectFailure = <E>(exit: Exit.Exit<unknown, E>): E => {
  if (Exit.isSuccess(exit)) {
    throw new Error("Expected the effect to fail.");
  }

  const failure = exit.cause.reasons.find(Cause.isFailReason);

  if (!failure) {
    throw Cause.squash(exit.cause);
  }

  return failure.error;
};

export const jsonResponse = <TBody>(
  body: TBody,
  init: Omit<ResponseInit, "headers"> & {
    readonly headers?: ResponseInit["headers"];
  } = {},
): Response =>
  new Response(JSON.stringify(body), {
    ...init,
    headers: {
      "content-type": "application/json",
      ...Object.fromEntries(new globalThis.Headers(init.headers).entries()),
    },
  });

export const jsonRoute =
  (method: PutioHttpRequest["method"], path: string, body: Schema.Json): MockRequestHandler =>
  (request) => {
    expectRoute(request, method, path);

    return jsonResponse(body);
  };

export const emptyResponse = (init: ResponseInit = {}): Response => new Response(null, init);

export const arrayBufferResponse = (body: ArrayLike<number>, init: ResponseInit = {}): Response =>
  new Response(new Uint8Array(Array.from(body)), init);

const decodeRequestMethod = Schema.decodeUnknownSync(
  Schema.Literals(["GET", "POST", "PUT", "PATCH", "DELETE"]),
);

const toMockRequest = (input: RequestInfo | URL, init: RequestInit = {}): PutioHttpRequest => {
  if (!Predicate.isString(input)) {
    throw new Error("Expected the SDK fetch adapter to pass the request URL as a string.");
  }

  const request: PutioHttpRequest = {
    headers: new Headers(init.headers),
    method: decodeRequestMethod(init.method),
    url: input,
  };

  return init.body === undefined || init.body === null ? request : { ...request, body: init.body };
};

const mockFetchLayer = (handler: MockRequestHandler, handlerErrors: Array<unknown> = []) =>
  makePutioFetchLayer((input, init) => {
    try {
      return Promise.resolve(handler(toMockRequest(input, init)));
    } catch (error) {
      handlerErrors.push(error);

      return Promise.reject(error);
    }
  });

export const provideMockTransport =
  (handler: MockRequestHandler) =>
  <A, E, R>(layer: Layer.Layer<A, E, R>) =>
    Layer.provide(layer, mockFetchLayer(handler));

export const provideSdk = <A, E>(
  effect: Effect.Effect<A, E, PutioSdkContext>,
  handler: MockRequestHandler,
  config: PutioSdkOptions = {},
): Effect.Effect<A, E> =>
  Effect.suspend(() => {
    const handlerErrors: Array<unknown> = [];

    return effect.pipe(
      Effect.provide(Layer.merge(putioSdkLayer(config), mockFetchLayer(handler, handlerErrors))),
      Effect.exit,
      Effect.flatMap((exit) => (handlerErrors.length > 0 ? Effect.die(handlerErrors[0]) : exit)),
    );
  });

type InvalidCall = Effect.Effect<unknown, PutioSdkError | AnyPutioOperationError, PutioSdkContext>;

export const expectInvalidInputs = (
  calls: readonly [InvalidCall, ...Array<InvalidCall>],
  config: PutioSdkOptions = {},
) =>
  Effect.forEach(calls, (call, index) =>
    Effect.gen(function* () {
      const exit = yield* Effect.exit(
        provideSdk(
          call,
          () => {
            throw new Error(`Invalid input ${index + 1} reached transport`);
          },
          config,
        ),
      );

      const error = expectFailure(exit);
      expect(error, `Invalid input ${index + 1}`).toBeInstanceOf(PutioValidationError);

      return error;
    }),
  );

export const provideConfig = <A, E>(
  effect: Effect.Effect<A, E, PutioSdkConfig>,
  config: PutioSdkOptions = {},
) => effect.pipe(Effect.provide(putioSdkLayer(config)));

export const getAuthorizationHeader = (request: PutioHttpRequest) =>
  request.headers.get("authorization") ?? undefined;

const getBodyText = (request: PutioHttpRequest): string | null => {
  if (!request.body) {
    return null;
  }

  if (Predicate.isString(request.body)) {
    return request.body;
  }

  if (request.body instanceof URLSearchParams) {
    return request.body.toString();
  }

  if (request.body instanceof Uint8Array) {
    return new TextDecoder().decode(request.body);
  }

  throw new Error("Expected a textual request body.");
};

const decodeJsonBody = Schema.decodeUnknownSync(Schema.fromJsonString(Schema.Json));

export const getJsonBody = (request: PutioHttpRequest): Schema.Json => {
  const body = getBodyText(request);

  if (body === null) {
    throw new Error("Expected a JSON body.");
  }

  return decodeJsonBody(body);
};

export const getFormBody = (request: PutioHttpRequest): URLSearchParams => {
  const body = getBodyText(request);

  if (body === null) {
    throw new Error("Expected a form body.");
  }

  return new URLSearchParams(body);
};

export const getFormDataBody = (request: PutioHttpRequest): FormData => {
  if (!(request.body instanceof FormData)) {
    throw new Error("Expected a FormData body.");
  }

  return request.body;
};
