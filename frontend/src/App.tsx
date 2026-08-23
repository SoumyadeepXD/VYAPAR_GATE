import { useState, useEffect } from "react";
import { MerchantHeader } from "./components/MerchantHeader";
import { DemoControls } from "./components/DemoControls";
import { AIBuyerPanel } from "./components/AIBuyerPanel";
import { LiveAuditPanel, AuditEntry } from "./components/LiveAuditPanel";
import { ProductItem } from "./components/CatalogBrowser";

export default function App() {
  const [logs, setLogs] = useState<AuditEntry[]>([]);
  const [wsConnected, setWsConnected] = useState<boolean>(false);
  const [messages, setMessages] = useState<any[]>([]);
  const [budgetPaise, setBudgetPaise] = useState<number>(200000); // ₹2,000
  const [failureMode, setFailureMode] = useState<boolean>(false);
  const [loadingScenario, setLoadingScenario] = useState<string | null>(null);
  const [loadingChat, setLoadingChat] = useState<boolean>(false);

  // Fetch initial data & connect WebSocket
  useEffect(() => {
    fetchLogs();
    fetchDemoStatus();

    // Setup WebSocket for realtime audit log stream
    const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
    const host = window.location.host;
    const wsUrl = `${protocol}//${host}/ws/audit`;

    let ws: WebSocket | null = null;
    let reconnectTimeout: any = null;

    const connectWS = () => {
      ws = new WebSocket(wsUrl);

      ws.onopen = () => {
        console.log("[App WS] Connected to audit stream");
        setWsConnected(true);
      };

      ws.onmessage = (event) => {
        try {
          const payload = JSON.parse(event.data);
          if (payload.type === "AUDIT_ENTRY" && payload.data) {
            setLogs((prev) => {
              if (prev.some((p) => p.id === payload.data.id)) return prev;
              return [payload.data, ...prev];
            });
          }
        } catch (err) {
          console.error("Failed to parse WS audit message:", err);
        }
      };

      ws.onclose = () => {
        console.log("[App WS] Disconnected, retrying in 3s...");
        setWsConnected(false);
        reconnectTimeout = setTimeout(connectWS, 3000);
      };

      ws.onerror = (err) => {
        console.error("[App WS] Error:", err);
        ws?.close();
      };
    };

    connectWS();

    return () => {
      if (reconnectTimeout) clearTimeout(reconnectTimeout);
      if (ws) ws.close();
    };
  }, []);

  const fetchLogs = async () => {
    try {
      const res = await fetch("/api/audit");
      if (res.ok) {
        const json = await res.json();
        if (json.success && json.data) {
          setLogs(json.data);
        }
      }
    } catch (err) {
      console.error("Failed to fetch initial audit logs:", err);
    }
  };

  const fetchDemoStatus = async () => {
    try {
      const res = await fetch("/api/demo/status");
      if (res.ok) {
        const json = await res.json();
        if (json.success) {
          setFailureMode(json.failureMode);
        }
      }
    } catch (err) {
      console.error("Failed to fetch demo status:", err);
    }
  };

  const handleSendMessage = async (text: string, budget: number) => {
    const userMsgId = `msg_${Date.now()}`;
    const userMsg = {
      id: userMsgId,
      sender: "user" as const,
      text,
      timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
    };

    setMessages((prev) => [...prev, userMsg]);
    setLoadingChat(true);

    try {
      const res = await fetch("/api/buyer/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: text,
          budget_paise: budget,
        }),
      });

      const json = await res.json();
      if (json.success && json.data) {
        const agentResponse = json.data;
        const buyerMsg = {
          id: `msg_buyer_${Date.now()}`,
          sender: "buyer_agent" as const,
          text: agentResponse.reply,
          thought_process: agentResponse.thought_process,
          product: agentResponse.product_selected,
          checkout_result: agentResponse.checkout_result,
          timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
        };
        setMessages((prev) => [...prev, buyerMsg]);
      }
    } catch (err) {
      console.error("Failed to execute buyer chat:", err);
    } finally {
      setLoadingChat(false);
      fetchLogs();
    }
  };

  const handleSelectProductFromCatalog = (product: ProductItem) => {
    const budget = Math.max(budgetPaise, product.price_paise + 50000);
    setBudgetPaise(budget);
    handleSendMessage(`Buy ${product.name} (${product.sku})`, budget);
  };

  // Demo Scenarios

  const handleRunNormal = async () => {
    setLoadingScenario("normal");
    try {
      const res = await fetch("/api/demo/scenarios/normal", { method: "POST" });
      const json = await res.json();
      if (json.success && json.result) {
        const r = json.result;
        setMessages((prev) => [
          ...prev,
          {
            id: `msg_user_${Date.now()}`,
            sender: "user",
            text: "Find me a blue cotton kurta under ₹2,000 (Scenario 1: Normal Purchase)",
            timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
          },
          {
            id: `msg_buyer_${Date.now()}`,
            sender: "buyer_agent",
            text: r.reply,
            thought_process: r.thought_process,
            product: r.product_selected,
            checkout_result: r.checkout_result,
            timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
          },
        ]);
        fetchLogs();
      }
    } finally {
      setLoadingScenario(null);
    }
  };

  const handleRunBudgetViolation = async () => {
    setLoadingScenario("budget");
    try {
      const res = await fetch("/api/demo/scenarios/budget-violation", { method: "POST" });
      const json = await res.json();
      if (json.success && json.result) {
        const r = json.result;
        setMessages((prev) => [
          ...prev,
          {
            id: `msg_user_${Date.now()}`,
            sender: "user",
            text: "Buy a blue cotton kurta with ₹1,000 budget (Scenario 2: Budget Violation)",
            timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
          },
          {
            id: `msg_buyer_${Date.now()}`,
            sender: "buyer_agent",
            text: r.reply,
            thought_process: r.thought_process,
            product: r.product_selected,
            checkout_result: r.checkout_result,
            timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
          },
        ]);
        fetchLogs();
      }
    } finally {
      setLoadingScenario(null);
    }
  };

  const handleRunDiscountViolation = async () => {
    setLoadingScenario("discount");
    try {
      const res = await fetch("/api/demo/scenarios/discount-violation", { method: "POST" });
      const json = await res.json();
      if (json.success && json.result) {
        const r = json.result;
        setMessages((prev) => [
          ...prev,
          {
            id: `msg_user_${Date.now()}`,
            sender: "user",
            text: "Request 25% discount on Leather Wallet (Scenario 3: Discount Violation)",
            timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
          },
          {
            id: `msg_buyer_${Date.now()}`,
            sender: "buyer_agent",
            text: `Upsell agent requested a 25% discount on ${r.suggested_product?.name || "Product"}. Gatekeeper evaluated and rejected the request: ${r.gate_decision?.reason || "Exceeds merchant discount ceiling."}`,
            thought_process: [
              `Base item: ${r.base_sku}`,
              `Co-occurrence model suggested: ${r.suggested_product?.name} (${r.suggested_product?.sku})`,
              `Requested discount: 25%`,
              `Gatekeeper Decision: ${r.gate_decision?.result?.toUpperCase()} (${r.gate_decision?.reason})`,
            ],
            product: r.suggested_product,
            checkout_result: {
              status: "REJECTED",
              message: r.gate_decision?.reason || "Discount exceeds merchant ceiling of 10%",
              decision: r.gate_decision,
            },
            timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
          },
        ]);
        fetchLogs();
      }
    } finally {
      setLoadingScenario(null);
    }
  };

  const handleRunTimeoutRetry = async () => {
    setLoadingScenario("timeout_retry");
    try {
      const res = await fetch("/api/demo/scenarios/timeout-retry", { method: "POST" });
      const json = await res.json();
      if (json.success && json.result) {
        const r = json.result;
        setMessages((prev) => [
          ...prev,
          {
            id: `msg_user_${Date.now()}`,
            sender: "user",
            text: "Simulate Gateway Timeout + Idempotent Retry (Scenario 4)",
            timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
          },
          {
            id: `msg_buyer_${Date.now()}`,
            sender: "buyer_agent",
            text: `Step 1 (Timeout): Razorpay simulated gateway timeout -> Order safely placed in HELD state.\nStep 2 (Retry): Replay with identical intent ID verified existing order idempotently without duplicate debit.`,
            thought_process: [
              `Attempt 1 (Timeout): Order ${r.first_attempt?.razorpay_order_id} status -> HELD`,
              `Audit log updated with 'razorpay_timeout' and 'order_state HELD'`,
              `Attempt 2 (Retry): Idempotency check -> ${r.retry_attempt?.message || "Order retrieved safely"}`,
              `Duplicate charge prevented: YES`,
            ],
            checkout_result: {
              status: r.retry_attempt?.status || "CREATED",
              message: `Idempotency verified: Replay recovered successfully without duplicate charge.`,
              razorpay_order_id: r.retry_attempt?.razorpay_order_id,
            },
            timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
          },
        ]);
        fetchLogs();
      }
    } finally {
      setLoadingScenario(null);
    }
  };

  const handleToggleFailureMode = async () => {
    try {
      const res = await fetch("/api/demo/failure-mode", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ enabled: !failureMode }),
      });
      const json = await res.json();
      if (json.success) {
        setFailureMode(json.failureMode);
        fetchLogs();
      }
    } catch (err) {
      console.error("Failed to toggle failure mode:", err);
    }
  };

  const handleResetDemo = async () => {
    setLoadingScenario("reset");
    try {
      const res = await fetch("/api/demo/reset", { method: "POST" });
      const json = await res.json();
      if (json.success) {
        setLogs([]);
        setMessages([]);
        setFailureMode(false);
        fetchLogs();
      }
    } finally {
      setLoadingScenario(null);
    }
  };

  return (
    <div className="h-screen w-screen flex flex-col bg-slate-100 overflow-hidden text-slate-900 font-sans">
      {/* Merchant Header with Local AI Specs */}
      <MerchantHeader failureMode={failureMode} />

      {/* Demo Controls Bar */}
      <DemoControls
        onRunNormal={handleRunNormal}
        onRunBudgetViolation={handleRunBudgetViolation}
        onRunDiscountViolation={handleRunDiscountViolation}
        onRunTimeoutRetry={handleRunTimeoutRetry}
        onToggleFailureMode={handleToggleFailureMode}
        onResetDemo={handleResetDemo}
        failureMode={failureMode}
        loadingScenario={loadingScenario}
      />

      {/* Split Main View */}
      <main className="flex-1 grid grid-cols-1 md:grid-cols-2 overflow-hidden bg-white">
        {/* Left Panel - Local AI Buyer */}
        <AIBuyerPanel
          messages={messages}
          onSendMessage={handleSendMessage}
          loading={loadingChat || loadingScenario !== null}
          budgetPaise={budgetPaise}
          setBudgetPaise={setBudgetPaise}
        />

        {/* Right Panel - Live Gatekeeper Audit Trail & Merchant Catalog */}
        <LiveAuditPanel
          logs={logs}
          wsConnected={wsConnected}
          onSelectProductFromCatalog={handleSelectProductFromCatalog}
        />
      </main>
    </div>
  );
}
