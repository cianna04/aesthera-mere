import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";

const port = 3138;
const origin = `http://127.0.0.1:${port}`;
const server = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "-p", String(port)], {
  cwd: fileURLToPath(new URL("../", import.meta.url)),
  env: process.env,
  stdio: "ignore",
});

async function check(path, method = "GET") {
  let lastError;
  for (let attempt = 0; attempt < 40; attempt++) {
    try {
      const response = await fetch(`${origin}${path}`, { method, signal: AbortSignal.timeout(10000) });
      if (response.status !== 200) throw new Error(`${path}: HTTP ${response.status}`);
      if (method === "GET" && (await response.arrayBuffer()).byteLength < 1000) {
        throw new Error(`${path}: response was unexpectedly small`);
      }
      console.log(`Verified ${path}`);
      return;
    } catch (error) {
      lastError = error;
      await new Promise((resolve) => setTimeout(resolve, 500));
    }
  }
  throw lastError;
}

try {
  await check("/");
  await check("/about");
  await check("/promos");
  await check("/results");
  await check("/images/hero/hero1.png");
  await check("/images/treatments/premium%20facials/pf1.png");
  await check("/images/promotions/facials-holiday.jpg");
  await check("/images/doctors/dr-dan.png");
  await check("/images/results/photos/juvelook-before.webp");
  await check("/images/icon.png");
  await check("/_next/image?url=%2Fimages%2Fhero%2Fhero1.png&w=640&q=75");
  await check("/images/videos/BEReady%20Holiday%20Deals.mp4", "HEAD");
} finally {
  server.kill();
}
