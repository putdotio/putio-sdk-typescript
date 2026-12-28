import { Effect } from "effect";
import { describe, expect, it } from "@effect/vitest";

import { jsonRoute, provideSdk } from "../../test/support/sdk-test.js";
import { listTunnelRoutes } from "./tunnel.js";

describe("tunnel domain", () => {
  it.effect("covers tunnel routes", () =>
    Effect.gen(function* () {
      expect(
        yield* provideSdk(
          listTunnelRoutes(),
          jsonRoute("GET", "/v2/tunnel/routes", {
            routes: [
              {
                description: "Default route",
                hosts: ["1.1.1.1"],
                name: "default",
              },
            ],
            status: "OK",
          }),
          { accessToken: "token-123" },
        ),
      ).toEqual([
        {
          description: "Default route",
          hosts: ["1.1.1.1"],
          name: "default",
        },
      ]);
    }),
  );
});
