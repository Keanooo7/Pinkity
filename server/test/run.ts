// `npm test` runs every contract test; `npm test -- plan` runs only tests whose name contains "plan".
import { spawnSync } from "node:child_process";
const filter = process.argv[2];
const args = ["--test", ...(filter ? [`--test-name-pattern=${filter}`] : []), "test/contract.test.ts"];
process.exit(spawnSync(process.execPath, args, { stdio: "inherit", cwd: new URL("..", import.meta.url) }).status ?? 1);
