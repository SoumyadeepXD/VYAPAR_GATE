export type AgentPermission =
  | "catalog.read"
  | "checkout.request"
  | "upsell.suggest"
  | "campaign.send";

export interface AgentContext {
  agent_id: string;
  session_id: string;
  permissions: AgentPermission[];
}

export interface AgentResponse<T = unknown> {
  success: boolean;
  agent: string;
  action: string;
  data?: T;
  error?: string;
  decision?: unknown;
}
