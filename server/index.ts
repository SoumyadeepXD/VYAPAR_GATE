import express from "express";
import http from "http";
import cors from "cors";
import dotenv from "dotenv";
import path from "path";
import { fileURLToPath } from "url";

import catalogRouter from "./routes/catalog.js";
import checkoutRouter from "./routes/checkout.js";
import buyerRouter from "./routes/buyer.js";
import auditRouter from "./routes/audit.js";
import demoRouter from "./routes/demo.js";
import { AgentRouter } from "../agents/router.js";
import { initWebSocketServer } from "./websocket.js";

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json());

// Health Check
app.get("/health", (_req, res) => {
  res.json({
    status: "ok",
    app: "Vyapar Gate",
    timestamp: new Date().toISOString(),
  });
});

// API Routes
app.use("/api/catalog", catalogRouter);
app.use("/api/checkout", checkoutRouter);
app.use("/api/buyer", buyerRouter);
app.use("/api/audit", auditRouter);
app.use("/api/demo", demoRouter);

// Public Router / Orchestrator Endpoint
app.post("/api/agent", async (req, res) => {
  try {
    const response = await AgentRouter.route(req.body);
    res.json(response);
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Serve frontend static build if built
const frontendDist = path.join(__dirname, "../../frontend/dist");
app.use(express.static(frontendDist));
app.get("*", (req, res, next) => {
  if (req.path.startsWith("/api") || req.path.startsWith("/ws")) {
    return next();
  }
  res.sendFile(path.join(frontendDist, "index.html"), (err) => {
    if (err) next();
  });
});

// Create HTTP and WebSocket Server
const server = http.createServer(app);
initWebSocketServer(server);

server.listen(PORT, () => {
  console.log(`[Vyapar Gate Server] Running on http://localhost:${PORT}`);
  console.log(`[WebSocket Server] Listening on ws://localhost:${PORT}/ws/audit`);
});

export default app;
