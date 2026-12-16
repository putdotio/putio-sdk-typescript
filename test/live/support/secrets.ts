import { join } from "node:path";

type RequiredSecretKey = "PUTIO_TOKEN_FIRST_PARTY" | "PUTIO_TOKEN_THIRD_PARTY";

type OptionalSecretKey =
  | "PUTIO_CLIENT_ID"
  | "PUTIO_LIVE_OWNED_VIDEO_FILE_ID"
  | "PUTIO_LIVE_RSS_SOURCE_URL"
  | "PUTIO_TOKEN_PAYMENT_OWNER"
  | "PUTIO_TOKEN_PAYMENT_SUB_ACCOUNT"
  | "PUTIO_TOKEN_SECONDARY";

export const loadEnvFiles = (envFilePaths: ReadonlyArray<string>): void => {
  for (const envFilePath of envFilePaths) {
    try {
      process.loadEnvFile(envFilePath);
    } catch (error) {
      if (!(error instanceof Error) || !("code" in error) || error.code !== "ENOENT") {
        throw error;
      }
    }
  }
};

const packageRoot = join(import.meta.dirname, "../../..");

loadEnvFiles([join(packageRoot, ".env.local"), join(packageRoot, ".env")]);

export const readOptionalSecret = (key: OptionalSecretKey): string | undefined =>
  process.env[key]?.trim() || undefined;

const requireSecret = (key: RequiredSecretKey): string => {
  const value = process.env[key]?.trim();

  if (!value) {
    throw new Error(`Missing required secret environment variable: ${key}`);
  }

  return value;
};

export type PutioLiveTokens = {
  readonly firstPartyToken: string;
  readonly thirdPartyToken: string;
};

export const readLiveTokens = (): PutioLiveTokens => ({
  firstPartyToken: requireSecret("PUTIO_TOKEN_FIRST_PARTY"),
  thirdPartyToken: requireSecret("PUTIO_TOKEN_THIRD_PARTY"),
});

export const hasSecondaryToken = (): boolean =>
  readOptionalSecret("PUTIO_TOKEN_SECONDARY") !== undefined;
