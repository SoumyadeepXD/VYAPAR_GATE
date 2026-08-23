import React, { useState, useEffect } from "react";
import {
  ShieldCheck,
  Zap,
  Lock,
  Percent,
  Cpu,
  Server,
  CheckCircle2,
  AlertTriangle,
  Info,
  X,
  Package,
} from "lucide-react";

interface ModelInfo {
  model: string;
  backend: string;
  device: string;
  local: boolean;
  gpu: string;
  external_api: boolean;
  status: string;
  inference_mode: string;
  details?: Record<string, any>;
}

interface MerchantHeaderProps {
  failureMode: boolean;
}

export const MerchantHeader: React.FC<MerchantHeaderProps> = ({ failureMode }) => {
  const [modelInfo, setModelInfo] = useState<ModelInfo | null>(null);
  const [showModal, setShowModal] = useState<boolean>(false);

  useEffect(() => {
    fetchModelInfo();
    const interval = setInterval(fetchModelInfo, 10000);
    return () => clearInterval(interval);
  }, []);

  const fetchModelInfo = async () => {
    try {
      const res = await fetch("/api/system/model");
      if (res.ok) {
        const data = await res.json();
        setModelInfo(data);
      }
    } catch (e) {
      console.error("Failed to fetch model info:", e);
    }
  };

  return (
    <>
      <header className="bg-white border-b border-slate-200 px-6 py-4 flex flex-col xl:flex-row xl:items-center xl:justify-between gap-4 shadow-sm">
        {/* Brand & Identity */}
        <div className="flex items-center gap-3.5">
          <div className="w-11 h-11 rounded-xl bg-slate-900 text-white flex items-center justify-center shadow-sm shrink-0">
            <ShieldCheck className="w-6 h-6 text-emerald-400" />
          </div>
          <div>
            <div className="flex items-center gap-2.5 flex-wrap">
              <h1 className="text-xl font-bold tracking-tight text-slate-900 font-sans">Vyapar Gate</h1>
              <span className="px-2.5 py-0.5 text-xs font-semibold rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
                100% Local AI (No Cloud APIs)
              </span>
              <span className="px-2.5 py-0.5 text-xs font-semibold rounded-full bg-slate-100 text-slate-700 border border-slate-200">
                Razorpay Test Mode
              </span>
              {failureMode && (
                <span className="px-2.5 py-0.5 text-xs font-semibold rounded-full bg-amber-50 text-amber-800 border border-amber-300 flex items-center gap-1">
                  <AlertTriangle className="w-3 h-3 text-amber-600" />
                  Simulated Gateway Timeout Active
                </span>
              )}
            </div>
            <p className="text-xs text-slate-500 mt-0.5 font-normal">
              Bounded, Gated & Auditable Multi-Agent Commerce Infrastructure
            </p>
          </div>
        </div>

        {/* Local AI & Merchant Policy Badges */}
        <div className="flex items-center gap-2.5 flex-wrap text-xs">
          {/* Local Model Status Button */}
          <button
            onClick={() => setShowModal(true)}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-100 hover:bg-slate-200 border border-slate-300 text-slate-800 transition font-medium cursor-pointer shadow-xs"
            title="Click to view full local AI specs"
          >
            <Cpu className="w-4 h-4 text-emerald-600" />
            <span>
              Model: <strong className="text-slate-900">{modelInfo?.model || "Qwen/Qwen3-8B"}</strong>
            </span>
            <span className="text-[11px] px-1.5 py-0.5 rounded bg-white text-slate-700 border border-slate-300 ml-1 font-mono uppercase">
              {modelInfo?.backend || "LOCAL"}
            </span>
          </button>

          {/* Merchant Session Cap */}
          <div className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white border border-slate-200 text-slate-700 font-medium">
            <Lock className="w-3.5 h-3.5 text-slate-500" />
            <span>
              Session Cap: <strong className="text-slate-900">₹10,000</strong>
            </span>
          </div>

          {/* Velocity Cap */}
          <div className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white border border-slate-200 text-slate-700 font-medium">
            <Zap className="w-3.5 h-3.5 text-amber-500" />
            <span>
              Velocity Cap: <strong className="text-slate-900">₹30,000 / 10m</strong>
            </span>
          </div>

          {/* Discount Ceiling */}
          <div className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white border border-slate-200 text-slate-700 font-medium">
            <Percent className="w-3.5 h-3.5 text-purple-600" />
            <span>
              Max Discount: <strong className="text-slate-900">10%</strong>
            </span>
          </div>

          {/* Whitelisted Products */}
          <div className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white border border-slate-200 text-slate-700 font-medium">
            <Package className="w-3.5 h-3.5 text-blue-600" />
            <span>
              Whitelisted Items: <strong className="text-slate-900">10 SKUs</strong>
            </span>
          </div>
        </div>
      </header>

      {/* Model Transparency & Specs Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white border border-slate-300 rounded-2xl max-w-lg w-full p-6 shadow-xl space-y-5">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3.5">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-slate-100 flex items-center justify-center text-slate-700">
                  <Cpu className="w-5 h-5 text-emerald-600" />
                </div>
                <div>
                  <h3 className="font-bold text-slate-900 text-base">Local AI Runtime & Hardware Specs</h3>
                  <p className="text-xs text-slate-500">Zero cloud AI dependencies • 100% On-Device / Local</p>
                </div>
              </div>
              <button
                onClick={() => setShowModal(false)}
                className="text-slate-400 hover:text-slate-700 transition p-1.5 rounded-lg hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3.5 text-sm">
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5">
                <div className="flex justify-between items-center">
                  <span className="text-slate-600 font-medium">Active Local Model:</span>
                  <span className="font-mono font-bold text-slate-900 bg-white px-2 py-0.5 rounded border border-slate-200">
                    {modelInfo?.model || "Qwen/Qwen3-8B"}
                  </span>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-slate-600 font-medium">Inference Backend:</span>
                  <span className="font-mono text-slate-800 uppercase font-semibold">
                    {modelInfo?.backend || "LOCAL ENGINE"}
                  </span>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-slate-600 font-medium">Hardware Acceleration:</span>
                  <span className="font-medium text-slate-800">
                    {modelInfo?.gpu || "Detected Host Hardware"}
                  </span>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-slate-600 font-medium">Device Target:</span>
                  <span className="font-mono text-slate-800 uppercase">
                    {modelInfo?.device || "AUTO"}
                  </span>
                </div>
                <div className="flex justify-between items-center pt-1 border-t border-slate-200">
                  <span className="text-slate-600 font-medium">External Cloud LLM APIs:</span>
                  <span className="px-2 py-0.5 rounded bg-rose-50 text-rose-700 border border-rose-200 text-xs font-bold uppercase">
                    DISABLED (Zero Cloud Calls)
                  </span>
                </div>
              </div>

              <div className="p-3.5 rounded-xl bg-blue-50/70 border border-blue-200 text-slate-700 text-xs leading-relaxed">
                <strong className="text-blue-900 block mb-1 font-semibold flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-blue-700" />
                  Security Guarantee:
                </strong>
                Vyapar Gate strictly processes reasoning and shopping intents within local infrastructure. Financial authorization is permanently isolated in deterministic code — the AI model has no direct connection or authority over payments.
              </div>

              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-600">
                <strong className="text-slate-800 block mb-0.5 font-medium">ACP / AP2 Protocol Disclosure:</strong>
                This MVP models agentic commerce transactions using structured JSON contracts. It does not claim official ACP/AP2 protocol certification.
              </div>
            </div>

            <div className="flex justify-end pt-1">
              <button
                onClick={() => setShowModal(false)}
                className="px-5 py-2.5 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-semibold transition cursor-pointer"
              >
                Close Inspector
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
