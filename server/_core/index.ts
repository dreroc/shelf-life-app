import "dotenv/config";
import { createServer } from "http";
import { createApp } from "./app";
import { setupVite } from "./vite";

async function startServer() {
  const app = createApp({
    serveClient: process.env.NODE_ENV !== "development",
  });
  const server = createServer(app);

  if (process.env.NODE_ENV === "development") {
    await setupVite(app, server);
  }

  const port = Number(process.env.PORT || "3000");
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error("Invalid PORT");
  }
  const host =
    process.env.HOST ||
    (process.env.NODE_ENV === "development" ? "127.0.0.1" : "0.0.0.0");

  server.on("error", (error) => {
    console.error("Server failed:", error.message);
    process.exit(1);
  });
  server.listen(port, host, () =>
    console.log(`Server listening on http://${host}:${port}`)
  );
}

if (!process.env.VERCEL) {
  startServer().catch((error) => {
    console.error(error);
    process.exit(1);
  });
}

export { createApp };
