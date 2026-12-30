import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { localDatabaseId } from "./local-db-id.mjs";

const cfBin = fileURLToPath(new URL("../node_modules/cf/bin/cf", import.meta.url));
const id = localDatabaseId("mykeep");
execFileSync(process.execPath, [cfBin, "d1", "migrations", "apply", id, "--local"], { stdio: "inherit" });
