import { prisma } from "../database/client.js";
import { broadcastAuditEntry } from "../server/websocket.js";

export interface WriteAuditParams {
  decisionId?: string;
  sessionId: string;
  agent: string;
  action: string;
  status: string; // APPROVED, REJECTED, HELD, REQUESTED, SUCCESS, FAILED
  result?: string;
  reason?: string;
  amountPaise: number;
  metadata?: Record<string, unknown>;
}

export class AuditLogService {
  /**
   * Append-only audit logger. Writes entry to database and broadcasts real-time
   * update over WebSocket to listening clients.
   */
  static async write(entry: WriteAuditParams) {
    try {
      const savedLog = await prisma.auditLog.create({
        data: {
          decisionId: entry.decisionId || null,
          sessionId: entry.sessionId,
          agent: entry.agent,
          action: entry.action,
          status: entry.status,
          result: entry.result || null,
          reason: entry.reason || null,
          amountPaise: entry.amountPaise,
          metadataJson: entry.metadata ? JSON.stringify(entry.metadata) : null,
          timestamp: new Date(),
        },
      });

      const formattedEntry = {
        id: savedLog.id,
        decision_id: savedLog.decisionId,
        session_id: savedLog.sessionId,
        agent: savedLog.agent,
        action: savedLog.action,
        status: savedLog.status,
        result: savedLog.result,
        reason: savedLog.reason,
        amount_paise: savedLog.amountPaise,
        metadata: entry.metadata || {},
        timestamp: savedLog.timestamp.toISOString(),
      };

      // Broadcast to WebSocket clients
      broadcastAuditEntry(formattedEntry);

      return formattedEntry;
    } catch (error) {
      console.error("Failed to write audit log:", error);
      throw error;
    }
  }

  static async getLogs(filter?: {
    session_id?: string;
    agent?: string;
    action?: string;
    status?: string;
  }) {
    const whereClause: Record<string, string> = {};
    if (filter?.session_id) whereClause.sessionId = filter.session_id;
    if (filter?.agent) whereClause.agent = filter.agent;
    if (filter?.action) whereClause.action = filter.action;
    if (filter?.status) whereClause.status = filter.status;

    const logs = await prisma.auditLog.findMany({
      where: whereClause,
      orderBy: { timestamp: "desc" },
      take: 100,
    });

    return logs.map((log) => ({
      id: log.id,
      decision_id: log.decisionId,
      session_id: log.sessionId,
      agent: log.agent,
      action: log.action,
      status: log.status,
      result: log.result,
      reason: log.reason,
      amount_paise: log.amountPaise,
      metadata: log.metadataJson ? JSON.parse(log.metadataJson) : {},
      timestamp: log.timestamp.toISOString(),
    }));
  }
}
