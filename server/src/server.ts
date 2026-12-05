import { createServer } from "node:http";
import { networkInterfaces } from "node:os";
import { handle } from "./app.ts";

const port = Number(process.env.PORT ?? 8787);
createServer(handle).listen(port, "0.0.0.0", () => {
  const lan = Object.values(networkInterfaces())
    .flat()
    .find((i) => i?.family === "IPv4" && !i.internal)?.address;
  console.log(`In the Pink server on http://localhost:${port}` + (lan ? ` and http://${lan}:${port}` : ""));
  console.log(process.env.TRUSTEDROUTER_API_KEY ? "Live mode: model calls go through TrustedRouter" : "No TRUSTEDROUTER_API_KEY: only ?demo=1 and /api/zone work");
});
