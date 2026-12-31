import "dotenv/config";
import { createApp } from "./server/_core/app";

const app = createApp({ serveClient: true });

export default app;
