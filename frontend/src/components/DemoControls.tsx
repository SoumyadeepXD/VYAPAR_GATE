import React from "react";
import { Play, AlertTriangle, Percent, Clock, RotateCcw, RefreshCw, CheckCircle2 } from "lucide-react";

interface DemoControlsProps {
  onRunNormal: () => void;
  onRunBudgetViolation: () => void;
  onRunDiscountViolation: () => void;
  onRunTimeoutRetry: () => void;
  onToggleFailureMode: () => void;
  onResetDemo: () => void;
  failureMode: boolean;
  loadingScenario: string | null;
}

export const DemoControls: React.FC<DemoControlsProps> = ({
  onRunNormal,
  onRunBudgetViolation,
  onRunDiscountViolation,
  onRunTimeoutRetry,
  onToggleFailureMode,
  onResetDemo,
  failureMode,
  loadingScenario,
}) => {
  return (
    <div className="bg-slate-100/90 border-b border-slate-200 px-6 py-3 flex items-center gap-3 overflow-x-auto">
      <div className="flex items-center gap-1.5 text-xs font-bold text-slate-700 uppercase tracking-wider whitespace-nowrap mr-1">
        <span>Test Scenarios:</span>
      </div>

      {/* 1. Normal Purchase */}
      <button
        onClick={onRunNormal}
        disabled={loadingScenario !== null}
        className="flex items-center gap-2 px-3.5 py-2 text-xs font-semibold rounded-lg bg-white hover:bg-emerald-50 text-emerald-800 border border-emerald-300 hover:border-emerald-400 transition-all cursor-pointer disabled:opacity-50 whitespace-nowrap shadow-2xs"
      >
        <Play className="w-3.5 h-3.5 text-emerald-600 fill-emerald-600" />
        <span>1. Normal Purchase (₹2k Budget)</span>
      </button>

      {/* 2. Budget Violation */}
      <button
        onClick={onRunBudgetViolation}
        disabled={loadingScenario !== null}
        className="flex items-center gap-2 px-3.5 py-2 text-xs font-semibold rounded-lg bg-white hover:bg-rose-50 text-rose-800 border border-rose-300 hover:border-rose-400 transition-all cursor-pointer disabled:opacity-50 whitespace-nowrap shadow-2xs"
      >
        <AlertTriangle className="w-3.5 h-3.5 text-rose-600" />
        <span>2. Budget Violation (₹1k Budget)</span>
      </button>

      {/* 3. Discount Violation */}
      <button
        onClick={onRunDiscountViolation}
        disabled={loadingScenario !== null}
        className="flex items-center gap-2 px-3.5 py-2 text-xs font-semibold rounded-lg bg-white hover:bg-purple-50 text-purple-900 border border-purple-300 hover:border-purple-400 transition-all cursor-pointer disabled:opacity-50 whitespace-nowrap shadow-2xs"
      >
        <Percent className="w-3.5 h-3.5 text-purple-600" />
        <span>3. Discount Violation (25% vs 10%)</span>
      </button>

      {/* 4. Timeout & Idempotent Retry */}
      <button
        onClick={onRunTimeoutRetry}
        disabled={loadingScenario !== null}
        className="flex items-center gap-2 px-3.5 py-2 text-xs font-semibold rounded-lg bg-white hover:bg-amber-50 text-amber-900 border border-amber-300 hover:border-amber-400 transition-all cursor-pointer disabled:opacity-50 whitespace-nowrap shadow-2xs"
      >
        <RefreshCw className="w-3.5 h-3.5 text-amber-600" />
        <span>4. Timeout & Idempotent Retry</span>
      </button>

      {/* Timeout Simulation Toggle */}
      <button
        onClick={onToggleFailureMode}
        className={`flex items-center gap-2 px-3.5 py-2 text-xs font-semibold rounded-lg border transition-all cursor-pointer whitespace-nowrap shadow-2xs ${
          failureMode
            ? "bg-amber-100 text-amber-900 border-amber-400"
            : "bg-white text-slate-700 border-slate-300 hover:bg-slate-50"
        }`}
      >
        <Clock className="w-3.5 h-3.5 text-amber-600" />
        <span>
          Simulate Gateway Timeout: <strong className={failureMode ? "text-amber-900" : "text-slate-900"}>{failureMode ? "ACTIVE (ON)" : "OFF"}</strong>
        </span>
      </button>

      {/* Reset Demo */}
      <button
        onClick={onResetDemo}
        disabled={loadingScenario !== null}
        className="flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-slate-200 hover:bg-slate-300 text-slate-800 border border-slate-300 transition-all cursor-pointer disabled:opacity-50 ml-auto whitespace-nowrap shadow-2xs"
      >
        <RotateCcw className="w-3.5 h-3.5 text-slate-600" />
        <span>Reset All</span>
      </button>
    </div>
  );
};
