import { loadConfig } from "../src/config.js";
import { GptreeClient } from "../src/gptree/client.js";

async function main() {
  const config = loadConfig();
  const client = new GptreeClient(config);
  await client.checkAccess();
  console.log("GPTree authentication and provider access are valid");
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
