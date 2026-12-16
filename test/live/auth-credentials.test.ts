import { test } from "vite-plus/test";

import { getSecondaryAccount } from "./support/bootstrap.js";
import { assert, createLiveTokenClients } from "./support/harness.js";
import { hasSecondaryToken } from "./support/secrets.js";

test("provisioned tokens identify the expected account pair", async () => {
  const { authClient, oauthClient } = createLiveTokenClients();

  const [owner, app] = await Promise.all([
    authClient.account.getInfo({}),
    oauthClient.account.getInfo({}),
  ]);

  assert(owner.user_id === app.user_id, "Expected both tokens to belong to the same account");

  if (hasSecondaryToken()) {
    await getSecondaryAccount();
  }
});
