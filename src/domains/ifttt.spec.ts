import { PutioOperationError } from "../core/errors.js";
import { Effect } from "effect";
import { describe, expect, it } from "@effect/vitest";

import {
  expectRoute,
  jsonRoute,
  expectInvalidInputs,
  expectFailure,
  getFormBody,
  jsonResponse,
  provideSdk,
} from "../../test/support/sdk-test.js";
import { getIftttStatus, sendIftttEvent } from "./ifttt.js";

describe("ifttt domain", () => {
  it.effect("reads whether IFTTT is enabled", () =>
    Effect.gen(function* () {
      expect(
        yield* provideSdk(
          getIftttStatus(),
          jsonRoute("GET", "/v2/ifttt-client/status", { enabled: true, status: "OK" }),
          { accessToken: "token-123" },
        ),
      ).toEqual({ enabled: true });
    }),
  );

  it.effect("sends playback details with the client name", () =>
    provideSdk(
      sendIftttEvent({
        clientName: "SDK",
        eventType: "playback_started",
        ingredients: {
          client_id: "sdk",
          client_name: "SDK",
          created_at: "2026-08-02T00:00:00Z",
          file_id: 7,
          file_name: "SDK File",
          file_type: "VIDEO",
        },
      }),
      (request) => {
        expectRoute(request, "POST", "/v2/ifttt-client/event");

        const body = getFormBody(request);
        expect(body.get("client_name")).toBe("SDK");
        expect(body.get("event_type")).toBe("playback_started");
        expect(body.get("ingredients")).toContain("file_id");
        expect(body.get("ingredients")).toContain("created_at");

        return jsonResponse({ status: "OK" });
      },
      { accessToken: "token-123" },
    ),
  );

  it.effect("preserves nested ingredients in a custom event", () =>
    provideSdk(
      sendIftttEvent({
        eventType: "custom_event",
        ingredients: { nested: { enabled: true } },
      }),
      (request) => {
        const body = getFormBody(request);
        expect(body.get("event_type")).toBe("custom_event");
        expect(body.get("ingredients")).toContain('"nested"');

        return jsonResponse({ status: "OK" });
      },
      { accessToken: "token-123" },
    ),
  );

  it.effect("rejects invalid ifttt inputs before transport", () =>
    expectInvalidInputs([
      // @ts-expect-error JavaScript callers can provide null instead of a request object.
      sendIftttEvent(null),
      sendIftttEvent({ eventType: "", ingredients: {} }),
      sendIftttEvent({
        eventType: "playback_started",
        ingredients: { file_id: 7, file_name: "SDK File" },
      }),
      sendIftttEvent({
        eventType: "playback_stopped",
        ingredients: { file_id: 0, file_name: "SDK File", file_type: "VIDEO" },
      }),
      sendIftttEvent({
        eventType: "custom_event",
        // @ts-expect-error JavaScript callers can provide non-JSON ingredient values.
        ingredients: { created_at: new Date() },
      }),
      sendIftttEvent({
        eventType: "custom_event",
        ingredients: {},
        // @ts-expect-error JavaScript callers can provide unknown request properties.
        unexpected: true,
      }),
    ]),
  );

  it.effect("maps an ifttt event failure to an operation failure", () =>
    Effect.gen(function* () {
      const iftttFailure = yield* Effect.exit(
        provideSdk(
          sendIftttEvent({
            eventType: "playback_started",
            ingredients: {
              file_id: 7,
              file_name: "SDK File",
              file_type: "VIDEO",
            },
          }),
          () =>
            jsonResponse(
              {
                error_message: "Missing ingredients",
                error_type: "MISSING_INGREDIENTS",
                status_code: 400,
              },
              { status: 400 },
            ),
          { accessToken: "token-123" },
        ),
      );

      const iftttError = expectFailure(iftttFailure);
      expect(iftttError).toBeInstanceOf(PutioOperationError);
      expect(iftttError).toMatchObject({
        domain: "ifttt",
        operation: "sendEvent",
        reason: {
          errorType: "MISSING_INGREDIENTS",
          kind: "error_type",
        },
        status: 400,
      });
    }),
  );
});
