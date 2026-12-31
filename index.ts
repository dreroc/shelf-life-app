import "dotenv/config";
import "express";
import { createApp } from "./server/_core/app";

const app = createApp({ serveClient: true });

export default app;
