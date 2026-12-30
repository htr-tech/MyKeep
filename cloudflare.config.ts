import process from "node:process";
import { bindings, defineConfig, triggers } from "cf/config";
import { localDatabaseId } from "./scripts/local-db-id.mjs";

// Production resources are resolved by name; set MYKEEP_KV_NAMESPACE_ID when
// deploying to an existing KV namespace to keep its stored attachments.
const kvNamespaceId = process.env.MYKEEP_KV_NAMESPACE_ID;

export default defineConfig(({ mode }) => ({
  worker: {
    name: "mykeep",
    compatibilityDate: "2026-12-30",
    entrypoint: "worker/index.ts",
    workersDev: true,
    previewUrls: false,
    assets: {
      notFoundHandling: "single-page-application",
      runWorkerFirst: ["/api/*"],
    },
    triggers: [triggers.scheduled({ schedule: "0 18 * * *" })],
    env: {
      DB: bindings.d1({
        name: "mykeep",
        ...(mode === "development" ? { id: localDatabaseId("mykeep") } : {}),
      }),
      MyKeepDB: bindings.kv({
        ...(kvNamespaceId ? { id: kvNamespaceId } : {}),
        dev: { remote: true },
      }),
    },
  },
}));
