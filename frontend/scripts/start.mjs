// Run the same standalone server used by the container, including static assets.
import { cpSync, existsSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

const portIndex = process.argv.indexOf("--port");
if (portIndex !== -1) process.env.PORT = process.argv[portIndex + 1];
process.env.HOSTNAME ||= "127.0.0.1";
process.env.NODE_ENV = "production";
const output = resolve(".next/standalone");
if (!existsSync(output)) throw new Error("Run npm run build before npm start.");
cpSync(".next/static", resolve(output, ".next/static"), { recursive: true });
if (existsSync("public"))
  cpSync("public", resolve(output, "public"), { recursive: true });
await import(pathToFileURL(resolve(output, "server.js")).href);
