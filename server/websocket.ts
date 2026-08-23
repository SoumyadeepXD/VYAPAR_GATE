import { WebSocketServer, WebSocket } from "ws";
import { Server } from "http";

let wss: WebSocketServer | null = null;
const clients = new Set<WebSocket>();

export function initWebSocketServer(server: Server) {
  wss = new WebSocketServer({ server, path: "/ws/audit" });

  wss.on("connection", (ws) => {
    clients.add(ws);
    console.log(`[WebSocket] Client connected. Total active clients: ${clients.size}`);

    ws.on("close", () => {
      clients.delete(ws);
      console.log(`[WebSocket] Client disconnected. Total active clients: ${clients.size}`);
    });

    ws.on("error", (err) => {
      console.error("[WebSocket] Error:", err);
    });
  });

  return wss;
}

export function broadcastAuditEntry(entry: unknown) {
  const payload = JSON.stringify({ type: "AUDIT_ENTRY", data: entry });

  for (const client of clients) {
    if (client.readyState === WebSocket.OPEN) {
      try {
        client.send(payload);
      } catch (err) {
        console.error("[WebSocket] Send failed:", err);
      }
    }
  }
}
