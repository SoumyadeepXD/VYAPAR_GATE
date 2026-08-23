import React, { useState } from "react";
import {
  ShieldCheck,
  Filter,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  ChevronDown,
  ChevronUp,
  Radio,
  Package,
  Layers,
  FileText,
} from "lucide-react";
import { CatalogBrowser, ProductItem } from "./CatalogBrowser";

export interface AuditEntry {
  id: string;
  decision_id?: string;
  session_id: string;
  agent: string;
  action: string;
  status: string;
  result?: string;
  reason?: string;
  amount_paise: number;
  metadata?: Record<string, any>;
  timestamp: string;
}

interface LiveAuditPanelProps {
  logs: AuditEntry[];
  wsConnected: boolean;
  onSelectProductFromCatalog?: (product: ProductItem) => void;
}

const CHECK_LABELS: Record<string, string> = {
  sku_whitelisted: "Product is on merchant whitelist",
  within_session_cap: "Within ₹10,000 session spending cap",
  within_velocity_limit: "Within ₹30,000 10-minute velocity limit",
  within_max_quantity: "Quantity is within max allowed limit",
  within_stock: "Requested quantity is available in stock",
  within_budget: "Cart total is within buyer's stated budget",
  within_discount_ceiling: "Discount is within 10% merchant ceiling",
  agent_permitted: "Agent has permission for this operation",
};

export const LiveAuditPanel: React.FC<LiveAuditPanelProps> = ({
  logs,
  wsConnected,
  onSelectProductFromCatalog,
}) => {
  const [activeTab, setActiveTab] = useState<"audit" | "catalog">("audit");
  const [filterStatus, setFilterStatus] = useState<string>("ALL");
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});

  const toggleExpand = (id: string) => {
    setExpandedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const filteredLogs = logs.filter((log) => {
    if (filterStatus === "ALL") return true;
    if (filterStatus === "APPROVED") return log.status === "APPROVED" || log.status === "SUCCESS";
    if (filterStatus === "REJECTED") return log.status === "REJECTED" || log.status === "FAILED";
    if (filterStatus === "HELD") return log.status === "HELD";
    if (filterStatus === "RAZORPAY") return log.agent === "RAZORPAY";
    return true;
  });

  return (
    <div className="flex flex-col h-full bg-slate-100">
      {/* Tab & Status Header */}
      <div className="px-6 py-3 border-b border-slate-200 flex items-center justify-between bg-white">
        {/* Tab Switcher */}
        <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl border border-slate-200">
          <button
            onClick={() => setActiveTab("audit")}
            className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
              activeTab === "audit"
                ? "bg-white text-slate-900 shadow-2xs"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            <ShieldCheck className="w-4 h-4 text-emerald-600" />
            <span>Live Gatekeeper Audit ({logs.length})</span>
          </button>

          <button
            onClick={() => setActiveTab("catalog")}
            className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
              activeTab === "catalog"
                ? "bg-white text-slate-900 shadow-2xs"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            <Package className="w-4 h-4 text-blue-600" />
            <span>Merchant Catalog (10 SKUs)</span>
          </button>
        </div>

        {/* Live WebSocket Status Badge */}
        <div className="flex items-center gap-1.5 px-3 py-1 rounded-full bg-slate-50 border border-slate-200 text-xs font-medium">
          <Radio className={`w-3.5 h-3.5 ${wsConnected ? "text-emerald-600 animate-pulse" : "text-slate-400"}`} />
          <span className={wsConnected ? "text-emerald-800 font-semibold text-[11px]" : "text-slate-500 text-[11px]"}>
            {wsConnected ? "REALTIME STREAM ACTIVE" : "CONNECTING..."}
          </span>
        </div>
      </div>

      {activeTab === "catalog" ? (
        <div className="flex-1 overflow-hidden">
          <CatalogBrowser
            onSelectProduct={(product) => {
              if (onSelectProductFromCatalog) {
                onSelectProductFromCatalog(product);
              }
            }}
          />
        </div>
      ) : (
        <>
          {/* Filter Bar */}
          <div className="px-6 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center gap-2 overflow-x-auto">
            <div className="flex items-center gap-1 text-xs text-slate-500 font-medium mr-1 shrink-0">
              <Filter className="w-3.5 h-3.5 text-slate-400" />
              <span>Filter:</span>
            </div>
            {["ALL", "APPROVED", "REJECTED", "HELD", "RAZORPAY"].map((status) => (
              <button
                key={status}
                onClick={() => setFilterStatus(status)}
                className={`px-3 py-1 rounded-lg text-xs font-semibold transition cursor-pointer shrink-0 ${
                  filterStatus === status
                    ? "bg-slate-900 text-white shadow-2xs"
                    : "bg-white text-slate-600 hover:bg-slate-200/70 border border-slate-200"
                }`}
              >
                {status}
              </button>
            ))}
          </div>

          {/* Audit Log Stream */}
          <div className="flex-1 overflow-y-auto p-4 space-y-3">
            {filteredLogs.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-center p-6 text-slate-500">
                <FileText className="w-10 h-10 mb-2 stroke-1 text-slate-400" />
                <p className="text-sm font-medium text-slate-700">No audit records yet</p>
                <p className="text-xs text-slate-500 mt-1">
                  Actions taken by the AI buyer or test scenarios will append here in real-time.
                </p>
              </div>
            ) : (
              filteredLogs.map((log) => {
                const isExpanded = !!expandedIds[log.id];
                const timeStr = new Date(log.timestamp).toLocaleTimeString("en-US", {
                  hour12: false,
                  hour: "2-digit",
                  minute: "2-digit",
                  second: "2-digit",
                });

                const checks = log.metadata?.checks;

                return (
                  <div
                    key={log.id}
                    className="p-4 rounded-xl bg-white border border-slate-200 hover:border-slate-300 transition shadow-2xs"
                  >
                    {/* Top Row: Timestamp, Agent, Action, Status */}
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs text-slate-500">{timeStr}</span>

                        {/* Agent Badge */}
                        <span className="px-2 py-0.5 rounded text-[11px] font-bold tracking-wide uppercase bg-slate-100 text-slate-800 border border-slate-200">
                          {log.agent}
                        </span>

                        {/* Action Title */}
                        <span className="text-xs font-semibold text-slate-900">{log.action}</span>
                      </div>

                      {/* Status Badge */}
                      <div>
                        {(log.status === "APPROVED" || log.status === "SUCCESS") && (
                          <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-emerald-50 text-emerald-800 border border-emerald-300 flex items-center gap-1">
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                            {log.status}
                          </span>
                        )}

                        {(log.status === "REJECTED" || log.status === "FAILED") && (
                          <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-rose-50 text-rose-800 border border-rose-300 flex items-center gap-1">
                            <XCircle className="w-3.5 h-3.5 text-rose-600" />
                            {log.status}
                          </span>
                        )}

                        {log.status === "HELD" && (
                          <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-amber-50 text-amber-900 border border-amber-300 flex items-center gap-1">
                            <AlertTriangle className="w-3.5 h-3.5 text-amber-600" />
                            HELD SAFELY
                          </span>
                        )}

                        {log.status === "REQUESTED" && (
                          <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-blue-50 text-blue-800 border border-blue-200">
                            REQUESTED
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Transaction Amount */}
                    {log.amount_paise > 0 && (
                      <div className="mt-2 text-xs text-slate-600 flex items-center justify-between border-t border-slate-100 pt-2">
                        <span>Transaction Value:</span>
                        <span className="font-mono font-bold text-slate-900 text-sm">
                          ₹{(log.amount_paise / 100).toLocaleString("en-IN", { minimumFractionDigits: 2 })}
                        </span>
                      </div>
                    )}

                    {/* Reason / Explanation */}
                    {log.reason && (
                      <div
                        className={`mt-2 p-2.5 rounded-lg text-xs leading-relaxed ${
                          log.status === "REJECTED" || log.status === "FAILED"
                            ? "bg-rose-50 border border-rose-200 text-rose-900"
                            : log.status === "HELD"
                            ? "bg-amber-50 border border-amber-200 text-amber-900"
                            : "bg-slate-50 border border-slate-200 text-slate-700"
                        }`}
                      >
                        <strong>Details:</strong> {log.reason}
                      </div>
                    )}

                    {/* Gatekeeper Deterministic Checks Toggle */}
                    {checks && (
                      <button
                        onClick={() => toggleExpand(log.id)}
                        className="mt-2.5 flex items-center gap-1.5 text-xs font-semibold text-slate-700 hover:text-slate-900 transition cursor-pointer"
                      >
                        <span>Deterministic Gatekeeper Checks ({Object.keys(checks).length})</span>
                        {isExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                      </button>
                    )}

                    {/* Expanded Checks Matrix */}
                    {isExpanded && checks && (
                      <div className="mt-2.5 p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-1.5 text-xs">
                        <div className="text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1">
                          Safety Policy Evaluation:
                        </div>
                        {Object.entries(checks).map(([checkKey, pass]) => {
                          const label = CHECK_LABELS[checkKey] || checkKey;
                          return (
                            <div
                              key={checkKey}
                              className={`flex items-center justify-between p-2 rounded-lg border ${
                                pass
                                  ? "bg-emerald-50/70 border-emerald-200 text-emerald-900"
                                  : "bg-rose-50 border-rose-200 text-rose-900"
                              }`}
                            >
                              <span className="font-medium text-xs">{label}</span>
                              {pass ? (
                                <span className="flex items-center gap-1 text-xs font-bold text-emerald-700">
                                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                                  PASS
                                </span>
                              ) : (
                                <span className="flex items-center gap-1 text-xs font-bold text-rose-700">
                                  <XCircle className="w-4 h-4 text-rose-600 shrink-0" />
                                  FAILED
                                </span>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </>
      )}
    </div>
  );
};
