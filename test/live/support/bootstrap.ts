import { createPutioSdkPromiseClient } from "../../../dist/index.js";
import type { PutioSdkPromiseClient } from "../../../dist/index.js";
import { readLiveTokens, readOptionalSecret } from "./secrets.ts";

const loadSecondaryAccount = async () => {
  const accessToken = readOptionalSecret("PUTIO_TOKEN_SECONDARY");

  if (!accessToken) {
    throw new Error("Supply PUTIO_TOKEN_SECONDARY for two-account tests.");
  }

  const primary = createPutioSdkPromiseClient({ accessToken: readLiveTokens().firstPartyToken });
  const client = createPutioSdkPromiseClient({ accessToken });

  const [owner, friend] = await Promise.all([
    primary.account.getInfo({}),
    client.account.getInfo({}),
  ]);

  if (owner.user_id === friend.user_id) {
    throw new Error("The secondary test token must belong to a different account.");
  }

  return { client, primaryUsername: owner.username, secondaryUsername: friend.username };
};

let secondary: ReturnType<typeof loadSecondaryAccount> | undefined;

export const getSecondaryAccount = () => (secondary ??= loadSecondaryAccount());

export const getSecondaryClient = async (): Promise<PutioSdkPromiseClient> =>
  (await getSecondaryAccount()).client;
