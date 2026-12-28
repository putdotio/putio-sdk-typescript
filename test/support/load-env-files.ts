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
