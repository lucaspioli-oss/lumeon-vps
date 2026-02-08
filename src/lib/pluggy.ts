import { PluggyClient } from "pluggy-sdk";

const globalForPluggy = globalThis as unknown as {
  pluggyClient: PluggyClient | undefined;
};

function getPluggyClient(): PluggyClient {
  if (!process.env.PLUGGY_CLIENT_ID || !process.env.PLUGGY_CLIENT_SECRET) {
    throw new Error("PLUGGY_CLIENT_ID and PLUGGY_CLIENT_SECRET must be set");
  }

  if (!globalForPluggy.pluggyClient) {
    globalForPluggy.pluggyClient = new PluggyClient({
      clientId: process.env.PLUGGY_CLIENT_ID,
      clientSecret: process.env.PLUGGY_CLIENT_SECRET,
    });
  }

  return globalForPluggy.pluggyClient;
}

export const pluggyClient = getPluggyClient();
