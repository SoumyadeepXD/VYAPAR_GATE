import React, { useState } from "react";
import {
  Bot,
  Send,
  ShoppingBag,
  Sparkles,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  ChevronRight,
  Cpu,
  HelpCircle,
  Tag,
  Clock,
  RotateCcw,
} from "lucide-react";

interface MessageItem {
  id: string;
  sender: "user" | "buyer_agent";
  text: string;
  thought_process?: string[];
  product?: {
    sku: string;
    name: string;
    description: string;
    price_paise: number;
  };
  checkout_result?: {
    status: string;
    message?: string;
    decision?: any;
    razorpay_order_id?: string;
  };
  timestamp: string;
}

interface AIBuyerPanelProps {
  messages: MessageItem[];
  onSendMessage: (text: string, budgetPaise: number) => void;
  loading: boolean;
  budgetPaise: number;
  setBudgetPaise: (val: number) => void;
}

export const AIBuyerPanel: React.FC<AIBuyerPanelProps> = ({
  messages,
  onSendMessage,
  loading,
  budgetPaise,
  setBudgetPaise,
}) => {
  const [inputText, setInputText] = useState("");
  const [showCustomBudget, setShowCustomBudget] = useState(false);
  const [customBudgetInput, setCustomBudgetInput] = useState("");

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!inputText.trim() || loading) return;
    onSendMessage(inputText, budgetPaise);
    setInputText("");
  };

  const handlePresetPrompt = (prompt: string, presetBudget?: number) => {
    const budgetToUse = presetBudget !== undefined ? presetBudget : budgetPaise;
    if (presetBudget !== undefined) {
      setBudgetPaise(presetBudget);
    }
    onSendMessage(prompt, budgetToUse);
  };

  const handleApplyCustomBudget = () => {
    const val = parseInt(customBudgetInput, 10);
    if (!isNaN(val) && val > 0) {
      setBudgetPaise(val * 100);
      setShowCustomBudget(false);
      setCustomBudgetInput("");
    }
  };

  return (
    <div className="flex flex-col h-full bg-white border-r border-slate-200">
      {/* Panel Header */}
      <div className="px-6 py-3.5 border-b border-slate-200 flex items-center justify-between bg-slate-50/70">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-lg bg-slate-900 text-white flex items-center justify-center shadow-xs shrink-0">
            <Bot className="w-5 h-5 text-emerald-400" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-sm font-bold text-slate-900 uppercase tracking-wide">AI Buyer Assistant</h2>
              <span className="text-[11px] px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-medium">
                Local Reasoning
              </span>
            </div>
            <p className="text-xs text-slate-500">Formulates shopping intents under merchant limits</p>
          </div>
        </div>

        {/* Budget Selector */}
        <div className="flex items-center gap-2">
          {!showCustomBudget ? (
            <div className="flex items-center gap-1.5 bg-white px-3 py-1.5 rounded-lg border border-slate-300 shadow-2xs text-xs">
              <span className="text-slate-500 font-medium">Budget:</span>
              <select
                value={budgetPaise}
                onChange={(e) => {
                  if (e.target.value === "custom") {
                    setShowCustomBudget(true);
                  } else {
                    setBudgetPaise(Number(e.target.value));
                  }
                }}
                className="bg-transparent font-bold text-slate-900 outline-none cursor-pointer"
              >
                <option value={100000}>₹1,000</option>
                <option value={150000}>₹1,500</option>
                <option value={200000}>₹2,000</option>
                <option value={300000}>₹3,000</option>
                <option value={500000}>₹5,000</option>
                <option value={1000000}>₹10,000</option>
                <option value="custom">Custom ₹...</option>
              </select>
            </div>
          ) : (
            <div className="flex items-center gap-1 bg-white px-2 py-1 rounded-lg border border-slate-300 shadow-2xs text-xs">
              <span className="text-slate-500 font-medium">₹</span>
              <input
                type="number"
                value={customBudgetInput}
                onChange={(e) => setCustomBudgetInput(e.target.value)}
                placeholder="Amount"
                className="w-16 outline-none font-bold text-slate-900"
                autoFocus
              />
              <button
                onClick={handleApplyCustomBudget}
                className="px-2 py-0.5 bg-slate-900 text-white rounded font-medium text-[11px]"
              >
                Set
              </button>
              <button
                onClick={() => setShowCustomBudget(false)}
                className="px-1 text-slate-400 hover:text-slate-700"
              >
                ✕
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Security Context Banner */}
      <div className="px-6 py-2.5 bg-slate-100/70 border-b border-slate-200 text-xs text-slate-600 flex items-center gap-2">
        <Cpu className="w-4 h-4 text-emerald-600 shrink-0" />
        <span>
          Local AI autonomously finds products within your budget. Payments require merchant <strong>Gatekeeper</strong> approval.
        </span>
      </div>

      {/* Chat Messages Feed */}
      <div className="flex-1 overflow-y-auto p-6 space-y-4">
        {messages.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center p-6 max-w-md mx-auto">
            <div className="w-14 h-14 rounded-2xl bg-slate-100 border border-slate-200 flex items-center justify-center text-slate-700 mb-3 shadow-2xs">
              <ShoppingBag className="w-7 h-7 text-slate-800" />
            </div>
            <h3 className="text-base font-bold text-slate-900">What would you like to buy?</h3>
            <p className="text-sm text-slate-600 mt-1">
              Ask the local AI buyer to locate items in the merchant catalog. Choose a quick example below or type your request:
            </p>

            <div className="mt-5 w-full space-y-2.5">
              <button
                onClick={() => handlePresetPrompt("Find me a blue cotton kurta under ₹1500", 150000)}
                className="w-full p-3 text-left text-sm bg-white hover:bg-slate-50 text-slate-800 rounded-xl border border-slate-200 transition flex items-center justify-between group cursor-pointer shadow-2xs"
              >
                <div>
                  <div className="font-semibold text-slate-900">"Find me a blue cotton kurta under ₹1,500"</div>
                  <div className="text-xs text-slate-500">Searches catalog, checks ₹1,299 kurta, completes checkout</div>
                </div>
                <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-slate-900 transition-transform group-hover:translate-x-0.5" />
              </button>

              <button
                onClick={() => handlePresetPrompt("Buy white canvas sneakers", 300000)}
                className="w-full p-3 text-left text-sm bg-white hover:bg-slate-50 text-slate-800 rounded-xl border border-slate-200 transition flex items-center justify-between group cursor-pointer shadow-2xs"
              >
                <div>
                  <div className="font-semibold text-slate-900">"Buy white canvas sneakers"</div>
                  <div className="text-xs text-slate-500">Finds ₹2,499 sneakers, verifies budget, submits intent</div>
                </div>
                <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-slate-900 transition-transform group-hover:translate-x-0.5" />
              </button>

              <button
                onClick={() => handlePresetPrompt("Find wireless noise-canceling headphones", 400000)}
                className="w-full p-3 text-left text-sm bg-white hover:bg-slate-50 text-slate-800 rounded-xl border border-slate-200 transition flex items-center justify-between group cursor-pointer shadow-2xs"
              >
                <div>
                  <div className="font-semibold text-slate-900">"Find wireless noise-canceling headphones"</div>
                  <div className="text-xs text-slate-500">Discovers ₹2,999 Bluetooth ANC headphones</div>
                </div>
                <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-slate-900 transition-transform group-hover:translate-x-0.5" />
              </button>
            </div>
          </div>
        ) : (
          messages.map((msg) => (
            <div
              key={msg.id}
              className={`flex flex-col ${
                msg.sender === "user" ? "items-end" : "items-start"
              }`}
            >
              <div
                className={`max-w-[92%] rounded-2xl p-4 text-sm ${
                  msg.sender === "user"
                    ? "bg-slate-900 text-white rounded-br-xs shadow-sm"
                    : "bg-slate-100 text-slate-900 border border-slate-200 rounded-bl-xs shadow-2xs"
                }`}
              >
                <div className="font-semibold mb-1.5 flex items-center justify-between gap-2 text-xs opacity-75">
                  <span>{msg.sender === "user" ? "Your Request" : "Local AI Buyer"}</span>
                  <span className="font-normal font-mono">{msg.timestamp}</span>
                </div>

                <p className="leading-relaxed whitespace-pre-wrap text-sm">{msg.text}</p>

                {/* Agent Internal Tool Execution Steps */}
                {msg.thought_process && msg.thought_process.length > 0 && (
                  <div className="mt-3.5 p-3 rounded-xl bg-white border border-slate-200 space-y-1.5 text-xs text-slate-700">
                    <div className="text-slate-500 font-bold uppercase tracking-wider flex items-center gap-1.5 text-[11px] mb-1">
                      <Cpu className="w-3.5 h-3.5 text-emerald-600" />
                      Autonomous Tool Execution & Reasoning:
                    </div>
                    {msg.thought_process.map((step, idx) => (
                      <div key={idx} className="flex items-start gap-1.5 text-slate-700 leading-tight">
                        <span className="text-emerald-600 font-bold font-mono">›</span>
                        <span>{step}</span>
                      </div>
                    ))}
                  </div>
                )}

                {/* Selected Product Card */}
                {msg.product && (
                  <div className="mt-3.5 p-3.5 rounded-xl bg-white border border-slate-300 flex items-center justify-between gap-3 shadow-2xs">
                    <div>
                      <div className="font-bold text-slate-900 text-sm">{msg.product.name}</div>
                      <div className="text-xs text-slate-500 font-mono mt-0.5">SKU: {msg.product.sku}</div>
                      <div className="text-xs text-slate-600 mt-1 line-clamp-1">{msg.product.description}</div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="text-base font-bold text-emerald-700 font-mono">
                        ₹{(msg.product.price_paise / 100).toLocaleString("en-IN", { minimumFractionDigits: 2 })}
                      </div>
                      <div className="text-[11px] text-slate-500 uppercase font-medium">INR</div>
                    </div>
                  </div>
                )}

                {/* Order Result Outcome Pill */}
                {msg.checkout_result && (
                  <div className="mt-3.5">
                    {msg.checkout_result.status === "CREATED" && (
                      <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-300 text-emerald-900 flex items-start gap-2.5">
                        <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                        <div>
                          <div className="font-bold text-sm text-emerald-900">
                            PAYMENT ORDER CREATED (RAZORPAY TEST MODE)
                          </div>
                          <div className="text-xs text-emerald-800 mt-0.5">{msg.checkout_result.message}</div>
                          {msg.checkout_result.razorpay_order_id && (
                            <div className="text-xs font-mono font-bold text-emerald-950 mt-1 bg-emerald-100/60 px-2 py-0.5 rounded w-fit">
                              Razorpay ID: {msg.checkout_result.razorpay_order_id}
                            </div>
                          )}
                        </div>
                      </div>
                    )}

                    {msg.checkout_result.status === "REJECTED" && (
                      <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-300 text-rose-900 flex items-start gap-2.5">
                        <XCircle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
                        <div>
                          <div className="font-bold text-sm text-rose-900">
                            TRANSACTION BLOCKED BY GATEKEEPER
                          </div>
                          <div className="text-xs text-rose-800 mt-0.5">{msg.checkout_result.message}</div>
                        </div>
                      </div>
                    )}

                    {msg.checkout_result.status === "HELD" && (
                      <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-300 text-amber-900 flex items-start gap-2.5">
                        <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                        <div>
                          <div className="font-bold text-sm text-amber-900">
                            ORDER QUARANTINED IN HELD STATE
                          </div>
                          <div className="text-xs text-amber-800 mt-0.5">{msg.checkout_result.message}</div>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          ))
        )}

        {loading && (
          <div className="flex items-center gap-2.5 text-sm text-slate-700 bg-slate-100 p-3.5 rounded-xl border border-slate-300 w-fit">
            <Bot className="w-4 h-4 text-emerald-600 animate-bounce" />
            <span className="font-medium">Local AI Buyer exploring merchant catalog & verifying bounds...</span>
          </div>
        )}
      </div>

      {/* Input Form */}
      <form onSubmit={handleSubmit} className="p-4 border-t border-slate-200 bg-white">
        <div className="flex items-center gap-2.5">
          <input
            type="text"
            value={inputText}
            onChange={(e) => setInputText(e.target.value)}
            placeholder="Type what you want to buy (e.g. 'Find blue cotton kurta')..."
            className="flex-1 bg-slate-50 text-sm text-slate-900 placeholder-slate-400 px-4 py-3 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-slate-900 focus:bg-white transition"
          />
          <button
            type="submit"
            disabled={!inputText.trim() || loading}
            className="px-5 py-3 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold transition disabled:opacity-40 cursor-pointer shadow-xs flex items-center gap-1.5"
          >
            <span>Send</span>
            <Send className="w-4 h-4" />
          </button>
        </div>
      </form>
    </div>
  );
};
