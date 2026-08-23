import { Router } from "express";
import { AuditLogService } from "../../audit/audit_log.js";

const router = Router();

// GET /api/audit - Retrieve audit trail with optional filtering
router.get("/", async (req, res) => {
  try {
    const { session_id, agent, action, status } = req.query;

    const filter = {
      session_id: session_id ? (session_id as string) : undefined,
      agent: agent ? (agent as string) : undefined,
      action: action ? (action as string) : undefined,
      status: status ? (status as string) : undefined,
    };

    const logs = await AuditLogService.getLogs(filter);
    res.json({ success: true, data: logs });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

export default router;
