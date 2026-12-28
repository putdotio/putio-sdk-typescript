import { PutioValidationError, PutioContractError } from "../core/errors.js";
import { Cause, Effect, Exit, Schema, SchemaIssue, SchemaParser } from "effect";
import { runInNewContext } from "node:vm";
import { describe, expect, it } from "@effect/vitest";

import { PutioHttpClient, putioSdkLayer } from "../core/http.js";
import type { PutioSdkContext, PutioSdkOptions } from "../core/http.js";

import {
  expectRoute,
  expectFailure,
  getJsonBody,
  jsonResponse,
  provideSdk,
} from "../../test/support/sdk-test.js";
import {
  JsonObjectSchema,
  JsonValueSchema,
  deleteConfigKey,
  getConfigKey,
  getConfigKeyWith,
  readConfig,
  readConfigWith,
  setConfigKey,
  writeConfig,
} from "./config.js";
import type { PutioJsonObject, PutioJsonValue } from "./config.js";

const provideInMemoryJson = <A, E>(
  effect: Effect.Effect<A, E, PutioSdkContext>,
  body: () => object,
  config: PutioSdkOptions = {},
) =>
  effect.pipe(
    Effect.provideService(PutioHttpClient, {
      execute: () =>
        Effect.sync(() => ({
          arrayBuffer: Effect.succeed(new ArrayBuffer(0)),
          headers: new Headers({ "content-type": "application/json" }),
          json: Effect.succeed(body()),
          status: 200,
        })),
    }),
    Effect.provide(putioSdkLayer(config)),
  );

type CyclicValue = {
  self?: CyclicValue;
};

const decodeJsonValue = Schema.decodeUnknownSync(JsonValueSchema);

const decodeJsonObject = Schema.decodeUnknownSync(JsonObjectSchema);

describe("config domain", () => {
  it.effect("validates JSON config values and objects", () =>
    Effect.gen(function* () {
      expect(decodeJsonValue(null)).toBeNull();
      expect(decodeJsonValue(["sdk", 1, false])).toEqual(["sdk", 1, false]);
      expect(decodeJsonObject({ nested: { enabled: true } })).toEqual({
        nested: { enabled: true },
      });
      expect(() => decodeJsonValue(() => "nope")).toThrow("Expected a JSON-compatible value");
      expect(() => decodeJsonValue(Number.NaN)).toThrow("Expected a JSON-compatible value");
      expect(() => decodeJsonValue(Number.POSITIVE_INFINITY)).toThrow(
        "Expected a JSON-compatible value",
      );
      expect(() => decodeJsonObject(new Date())).toThrow("Expected a JSON object");
      const cyclicValue: CyclicValue = {};
      cyclicValue.self = cyclicValue;
      expect(() => decodeJsonValue(cyclicValue)).toThrow("Expected a JSON-compatible value");
      const sparseValue: Array<PutioJsonValue> = [];
      sparseValue.length = 1;
      expect(() => decodeJsonValue(sparseValue)).toThrow("Expected a JSON-compatible value");
      let lengthReads = 0;

      const lengthSpoof = new Proxy([Number.NaN], {
        get: () => {
          lengthReads += 1;

          return 0;
        },
      });

      expect(() => decodeJsonValue(lengthSpoof)).toThrow("Expected a JSON-compatible value");
      expect(lengthReads).toBe(0);
      const customArrayPrototype = Object.create(Array.prototype);
      const customPrototypeArray = ["sdk"];
      Object.setPrototypeOf(customPrototypeArray, customArrayPrototype);
      expect(() => decodeJsonValue(customPrototypeArray)).toThrow(
        "Expected a JSON-compatible value",
      );
      const forgedArrayPrototype: Record<string, PutioJsonValue> = Object.create(null);
      Object.defineProperty(forgedArrayPrototype, "constructor", { value: Array });
      const forgedPrototypeArray = ["sdk"];
      Object.setPrototypeOf(forgedPrototypeArray, forgedArrayPrototype);
      expect(() => decodeJsonValue(forgedPrototypeArray)).toThrow(
        "Expected a JSON-compatible value",
      );
      const nullPrototypeArray = ["sdk"];
      Object.setPrototypeOf(nullPrototypeArray, null);
      expect(() => decodeJsonValue(nullPrototypeArray)).toThrow("Expected a JSON-compatible value");
      const crossRealmArray: unknown = runInNewContext(`["sdk", 1, false]`);
      expect(decodeJsonValue(crossRealmArray)).toEqual(["sdk", 1, false]);
      let getterCalls = 0;
      const accessorValue: PutioJsonObject = {};
      Object.defineProperty(accessorValue, "count", {
        enumerable: true,
        get: () => {
          getterCalls += 1;

          return 1;
        },
      });

      const accessorExit = yield* Effect.exit(Schema.decodeEffect(JsonObjectSchema)(accessorValue));

      expect(accessorExit._tag).toBe("Failure");
      expect(getterCalls).toBe(0);
      const crossRealmConfig: unknown = runInNewContext(`({ locale: "en" })`);
      expect(decodeJsonObject(crossRealmConfig)).toEqual({ locale: "en" });
      const customPrototype: Record<string, PutioJsonValue> = Object.create(null);
      customPrototype.inherited = true;

      const customPrototypeConfig: Record<string, PutioJsonValue> = Object.create(customPrototype);

      customPrototypeConfig.locale = "en";
      expect(() => decodeJsonObject(customPrototypeConfig)).toThrow("Expected a JSON object");
      const forgedPrototype: Record<string, PutioJsonValue> = Object.create(null);
      Object.defineProperty(forgedPrototype, "constructor", { value: Object });

      const forgedPrototypeConfig: Record<string, PutioJsonValue> = Object.create(forgedPrototype);

      forgedPrototypeConfig.locale = "en";
      expect(() => decodeJsonObject(forgedPrototypeConfig)).toThrow("Expected a JSON object");
      expect(() => decodeJsonObject(["nope"])).toThrow("Expected a JSON object");

      const reportedInput = ["not-an-object"];

      const reportedExit = SchemaParser.decodeUnknownExit(JsonObjectSchema, {
        reportInput: true,
      })(reportedInput);

      expect(reportedExit._tag).toBe("Failure");

      if (Exit.isFailure(reportedExit)) {
        const failure = reportedExit.cause.reasons.find(Cause.isFailReason);
        expect(failure && SchemaIssue.hasInput(failure.error)).toBe(true);

        if (failure && SchemaIssue.hasInput(failure.error)) {
          expect(failure.error.input).toBe(reportedInput);
        }
      }
    }),
  );

  it.effect("reads full config with and without a caller schema", () =>
    Effect.gen(function* () {
      const responseConfig = {
        nested: {
          enabled: true,
        },
        theme: "dark",
      };

      const configResponse = { config: responseConfig, status: "OK" };

      const decodedConfig = yield* provideInMemoryJson(readConfig(), () => configResponse, {
        accessToken: "token-123",
      });

      expect(decodedConfig).toBe(responseConfig);
      expect(decodedConfig).toEqual({
        nested: {
          enabled: true,
        },
        theme: "dark",
      });

      expect(
        yield* provideSdk(
          readConfigWith(JsonObjectSchema),
          (request) => {
            expect(request.method).toBe("GET");

            return jsonResponse({
              config: {
                locale: "en",
              },
              status: "OK",
            });
          },
          { accessToken: "token-123" },
        ),
      ).toEqual({ locale: "en" });
    }),
  );

  it.effect("writes a config snapshot", () =>
    Effect.gen(function* () {
      const configInput: PutioJsonObject = { locale: "en" };
      let descriptorWalks = 0;

      const trackedConfig = new Proxy(configInput, {
        ownKeys: (target) => {
          descriptorWalks += 1;

          return Reflect.ownKeys(target);
        },
      });

      expect(
        yield* provideSdk(
          writeConfig(trackedConfig),
          (request) => {
            expectRoute(request, "PUT", "/v2/config");

            Object.defineProperty(configInput, "locale", { value: "tr" });
            expect(getJsonBody(request)).toEqual({
              config: {
                locale: "en",
              },
            });

            return jsonResponse({ status: "OK" });
          },
          { accessToken: "token-123" },
        ),
      ).toEqual({ status: "OK" });
      expect(descriptorWalks).toBe(1);
    }),
  );

  it.effect("reads untyped and typed config keys", () =>
    Effect.gen(function* () {
      expect(
        yield* provideSdk(
          getConfigKey("theme"),
          (request) => {
            expect(request.method).toBe("GET");
            expect(request.url).toBe("https://api.put.io/v2/config/theme");

            return jsonResponse({ status: "OK", value: "dark" });
          },
          { accessToken: "token-123" },
        ),
      ).toBe("dark");

      const responseValue = { enabled: true };
      const valueResponse = { status: "OK", value: responseValue };

      const decodedValue = yield* provideInMemoryJson(
        getConfigKey("feature"),
        () => valueResponse,
        { accessToken: "token-123" },
      );

      expect(decodedValue).toBe(responseValue);

      const responseArray = ["sdk", 1, false, null];

      const decodedArray = yield* provideInMemoryJson(
        getConfigKey("array"),
        () => ({ status: "OK", value: responseArray }),
        { accessToken: "token-123" },
      );

      expect(decodedArray).toBe(responseArray);

      expect(
        yield* provideSdk(
          getConfigKey("../account/info"),
          (request) => {
            expect(request.url).toBe("https://api.put.io/v2/config/..%2Faccount%2Finfo");

            return jsonResponse({ status: "OK", value: "encoded" });
          },
          { accessToken: "token-123" },
        ),
      ).toBe("encoded");

      expect(
        yield* provideSdk(
          getConfigKey("https://evil.test/path"),
          (request) => {
            expect(request.url).toBe("https://api.put.io/v2/config/https%3A%2F%2Fevil.test%2Fpath");

            return jsonResponse({ status: "OK", value: "encoded" });
          },
          { accessToken: "token-123" },
        ),
      ).toBe("encoded");

      expect(
        yield* provideSdk(
          getConfigKeyWith("autoplay", JsonValueSchema),
          () => jsonResponse({ status: "OK", value: true }),
          { accessToken: "token-123" },
        ),
      ).toBe(true);
    }),
  );

  it.effect("sets a config key", () =>
    Effect.gen(function* () {
      expect(
        yield* provideSdk(
          setConfigKey("theme", "light"),
          (request) => {
            expectRoute(request, "PUT", "/v2/config/theme");

            expect(getJsonBody(request)).toEqual({
              value: "light",
            });

            return jsonResponse({ status: "OK" });
          },
          { accessToken: "token-123" },
        ),
      ).toEqual({ status: "OK" });
    }),
  );

  it.effect("deletes a config key", () =>
    Effect.gen(function* () {
      expect(
        yield* provideSdk(
          deleteConfigKey("theme"),
          (request) => {
            expect(request.method).toBe("DELETE");

            return jsonResponse({ status: "OK" });
          },
          { accessToken: "token-123" },
        ),
      ).toEqual({ status: "OK" });
    }),
  );

  it.effect("rejects invalid config inputs before transport", () =>
    Effect.gen(function* () {
      const cyclicValue: CyclicValue = {};
      cyclicValue.self = cyclicValue;
      const sparseValue: Array<PutioJsonValue> = [];
      sparseValue.length = 1;
      let getterCalls = 0;
      const accessorValue: PutioJsonObject = {};
      Object.defineProperty(accessorValue, "count", {
        enumerable: true,
        get: () => {
          getterCalls += 1;

          return 1;
        },
      });

      let requestCount = 0;

      const invalidHandler = () => {
        requestCount += 1;

        return jsonResponse({ status: "OK" });
      };

      const invalidConfig = expectFailure(
        yield* Effect.exit(provideSdk(writeConfig({ count: Number.NaN }), invalidHandler)),
      );

      const cyclicConfig = expectFailure(
        yield* Effect.exit(provideSdk(writeConfig(cyclicValue), invalidHandler)),
      );

      const revokedConfig = Proxy.revocable<PutioJsonObject>({}, {});
      revokedConfig.revoke();

      const revokedConfigFailure = expectFailure(
        yield* Effect.exit(provideSdk(writeConfig(revokedConfig.proxy), invalidHandler)),
      );

      const emptyGetKey = expectFailure(
        yield* Effect.exit(provideSdk(getConfigKey(""), invalidHandler)),
      );

      const dotGetKey = expectFailure(
        yield* Effect.exit(provideSdk(getConfigKey(".."), invalidHandler)),
      );

      const malformedGetKey = expectFailure(
        yield* Effect.exit(provideSdk(getConfigKey("\uD800"), invalidHandler)),
      );

      const emptyTypedGetKey = expectFailure(
        yield* Effect.exit(provideSdk(getConfigKeyWith("", JsonValueSchema), invalidHandler)),
      );

      const invalidSetValue = expectFailure(
        yield* Effect.exit(
          provideSdk(
            // @ts-expect-error JavaScript callers can supply non-JSON values.
            setConfigKey("theme", undefined),
            invalidHandler,
          ),
        ),
      );

      const fakeSecret = "sdk-fake-secret-for-redaction";
      const sensitiveInvalidValue = { invalid: undefined, token: fakeSecret };

      const sensitiveInvalidError = expectFailure(
        yield* Effect.exit(
          provideSdk(
            // @ts-expect-error JavaScript callers can supply objects containing non-JSON values.
            setConfigKey("credentials", sensitiveInvalidValue),
            invalidHandler,
          ),
        ),
      );

      const sparseSetValue = expectFailure(
        yield* Effect.exit(provideSdk(setConfigKey("sparse", sparseValue), invalidHandler)),
      );

      const accessorConfig = expectFailure(
        yield* Effect.exit(provideSdk(writeConfig(accessorValue), invalidHandler)),
      );

      const emptySetKey = expectFailure(
        yield* Effect.exit(provideSdk(setConfigKey("", "light"), invalidHandler)),
      );

      const dotSetKey = expectFailure(
        yield* Effect.exit(provideSdk(setConfigKey(".", "light"), invalidHandler)),
      );

      const emptyDeleteKey = expectFailure(
        yield* Effect.exit(provideSdk(deleteConfigKey(""), invalidHandler)),
      );

      const dotDeleteKey = expectFailure(
        yield* Effect.exit(provideSdk(deleteConfigKey(".."), invalidHandler)),
      );

      expect(invalidConfig).toBeInstanceOf(PutioValidationError);
      expect(cyclicConfig).toBeInstanceOf(PutioValidationError);
      expect(revokedConfigFailure).toBeInstanceOf(PutioValidationError);
      expect(emptyGetKey).toBeInstanceOf(PutioValidationError);
      expect(dotGetKey).toBeInstanceOf(PutioValidationError);
      expect(malformedGetKey).toBeInstanceOf(PutioValidationError);
      expect(emptyTypedGetKey).toBeInstanceOf(PutioValidationError);
      expect(invalidSetValue).toBeInstanceOf(PutioValidationError);
      expect(sensitiveInvalidError).toBeInstanceOf(PutioValidationError);
      expect(String(sensitiveInvalidError.cause)).not.toContain(fakeSecret);
      expect(sparseSetValue).toBeInstanceOf(PutioValidationError);
      expect(accessorConfig).toBeInstanceOf(PutioValidationError);
      expect(emptySetKey).toBeInstanceOf(PutioValidationError);
      expect(dotSetKey).toBeInstanceOf(PutioValidationError);
      expect(emptyDeleteKey).toBeInstanceOf(PutioValidationError);
      expect(dotDeleteKey).toBeInstanceOf(PutioValidationError);
      expect(getterCalls).toBe(0);
      expect(requestCount).toBe(0);
    }),
  );

  it.effect("rejects invalid config response values", () =>
    Effect.gen(function* () {
      const cyclicValue: CyclicValue = {};
      cyclicValue.self = cyclicValue;
      const sparseValue: Array<unknown> = [];
      sparseValue.length = 1;
      const accessorValue = {};
      Object.defineProperty(accessorValue, "value", {
        enumerable: true,
        get: () => 1,
      });
      const forgedPrototype: Record<string, PutioJsonValue> = Object.create(null);
      Object.defineProperty(forgedPrototype, "constructor", { value: Object });

      const forgedValue: Record<string, PutioJsonValue> = Object.create(forgedPrototype);

      forgedValue.enabled = true;

      const lengthSpoof = new Proxy([Number.NaN], {
        get: () => 0,
      });

      const customPrototypeArray = ["sdk"];
      Object.setPrototypeOf(customPrototypeArray, Object.create(Array.prototype));

      const invalidValues = [
        Number.NaN,
        Number.POSITIVE_INFINITY,
        () => "nope",
        cyclicValue,
        sparseValue,
        accessorValue,
        forgedValue,
        lengthSpoof,
        customPrototypeArray,
        new Date(),
      ];

      const failures = yield* Effect.forEach(invalidValues, (value) =>
        Effect.exit(
          provideInMemoryJson(getConfigKey("invalid"), () => ({ status: "OK", value }), {
            accessToken: "token-123",
          }),
        ),
      );

      for (const exit of failures) {
        expect(expectFailure<unknown>(exit)).toBeInstanceOf(PutioContractError);
      }

      let fullConfigRequestCount = 0;

      const fullConfigFailure = expectFailure(
        yield* Effect.exit(
          provideInMemoryJson(
            readConfig(),
            () => {
              fullConfigRequestCount += 1;

              return { config: new Date(), status: "OK" };
            },
            { accessToken: "token-123" },
          ),
        ),
      );

      expect(fullConfigFailure).toBeInstanceOf(PutioContractError);
      expect(fullConfigRequestCount).toBe(1);

      let envelopeGetterCalls = 0;
      const valueEnvelope = { status: "OK" };
      Object.defineProperty(valueEnvelope, "value", {
        enumerable: true,
        get: () => {
          envelopeGetterCalls += 1;

          return "unsafe";
        },
      });
      const configEnvelope = { status: "OK" };
      Object.defineProperty(configEnvelope, "config", {
        enumerable: true,
        get: () => {
          envelopeGetterCalls += 1;

          return {};
        },
      });

      const valueEnvelopeFailure = expectFailure(
        yield* Effect.exit(
          provideInMemoryJson(getConfigKey("accessor"), () => valueEnvelope, {
            accessToken: "token-123",
          }),
        ),
      );

      const configEnvelopeFailure = expectFailure(
        yield* Effect.exit(
          provideInMemoryJson(readConfig(), () => configEnvelope, {
            accessToken: "token-123",
          }),
        ),
      );

      const typedValueFailure = expectFailure(
        yield* Effect.exit(
          provideInMemoryJson(
            getConfigKeyWith("typed-invalid", Schema.Unknown),
            () => ({ status: "OK", value: new Date() }),
            { accessToken: "token-123" },
          ),
        ),
      );

      const typedConfigFailure = expectFailure(
        yield* Effect.exit(
          provideInMemoryJson(
            readConfigWith(Schema.Unknown),
            () => ({ config: new Date(), status: "OK" }),
            { accessToken: "token-123" },
          ),
        ),
      );

      expect(valueEnvelopeFailure).toBeInstanceOf(PutioContractError);
      expect(configEnvelopeFailure).toBeInstanceOf(PutioContractError);
      expect(typedValueFailure).toBeInstanceOf(PutioContractError);
      expect(typedConfigFailure).toBeInstanceOf(PutioContractError);
      expect(envelopeGetterCalls).toBe(0);
    }),
  );

  it.effect("fails with PutioValidationError when a config value breaks the caller's schema", () =>
    Effect.gen(function* () {
      const callerSchema = Schema.Struct({ theme: Schema.Literal("dark") });

      const failures = yield* Effect.all([
        Effect.exit(
          provideSdk(
            readConfigWith(callerSchema),
            () => jsonResponse({ config: { theme: "light" }, status: "OK" }),
            { accessToken: "token-123" },
          ),
        ),
        Effect.exit(
          provideSdk(
            getConfigKeyWith("theme", Schema.Literal("dark")),
            () => jsonResponse({ status: "OK", value: "light" }),
            { accessToken: "token-123" },
          ),
        ),
      ]);

      for (const exit of failures) {
        expect(expectFailure<unknown>(exit)).toBeInstanceOf(PutioValidationError);
      }
    }),
  );

  it.effect("fails with PutioContractError when a typed config read gets a broken envelope", () =>
    Effect.gen(function* () {
      const failures = yield* Effect.all([
        Effect.exit(
          provideSdk(
            readConfigWith(Schema.Struct({ theme: Schema.Literal("dark") })),
            () => jsonResponse({ config: { theme: "dark" }, status: "ERROR" }),
            { accessToken: "token-123" },
          ),
        ),
        Effect.exit(
          provideSdk(
            getConfigKeyWith("theme", Schema.Literal("dark")),
            () => jsonResponse({ status: "OK" }),
            { accessToken: "token-123" },
          ),
        ),
      ]);

      for (const exit of failures) {
        expect(expectFailure<unknown>(exit)).toBeInstanceOf(PutioContractError);
      }
    }),
  );
});
