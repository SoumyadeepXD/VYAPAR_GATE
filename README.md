# Vyapar Gate — Local AI / No External AI API

> **The gate every rupee walks through — a bounded, gated, auditable multi-agent system that makes a Razorpay merchant transactable by an AI buyer, end to end.**

**Track:** AI Growth & Agentic Commerce  
**Detailed Guide & Reasoning:** [VYAPAR_GATE_SYSTEM_GUIDE.md](file:///Users/soumyadeepxd/Developer/razorpayyy/VYAPAR_GATE_SYSTEM_GUIDE.md)

---

## 1. What is Vyapar Gate?

**Vyapar Gate** enables autonomous AI buyers to discover merchant catalogs, reason over products, and request purchases, while enforcing **absolute, deterministic security boundaries** over every financial operation.

### The Central Principle:
> **The local AI decides what it wants to do. Deterministic code decides whether it is allowed to do it.**

---

## 2. Hard Security Constraint: Zero External AI APIs

Vyapar Gate runs its AI model **locally inside the backend infrastructure**. 

- **NO Anthropic Claude API**
- **NO OpenAI API**
- **NO Google Gemini API**
- **NO external cloud LLM inference APIs**

The application functions **100% offline** for all reasoning, catalog searches, buyer agent workflows, upsells, campaigns, and Gatekeeper validations. Network access is only required for downloading local weights initially and for communicating with **Razorpay Test Mode**.

---

## 3. Architecture

```mermaid
flowchart TD

    USER[User / AI Goal]

    UI[React Dashboard Vite + Tailwind]

    API[FastAPI Backend]

    ROUTER[Agent Router & Permissions]

    LLM[Local LLM Runtime vLLM / Ollama / Local Engine]

    BUYER[Buyer Agent]
    CATALOG[Catalog Agent Read-Only]
    CHECKOUT[Checkout Agent]
    UPSELL[Upsell Agent Suggest-Only]
    CAMPAIGN[Campaign Agent Templated]

    GATE[Deterministic Gatekeeper]

    PAYMENT[Approved Payment Service]

    RZP[Razorpay Test Mode]

    DB[(SQLite DB)]

    AUDIT[(Append-Only Realtime Audit Ledger)]

    USER --> UI
    UI --> API
    API --> ROUTER

    ROUTER --> BUYER
    ROUTER --> CATALOG
    ROUTER --> CHECKOUT
    ROUTER --> UPSELL
    ROUTER --> CAMPAIGN

    BUYER --> LLM
    UPSELL --> LLM
    CAMPAIGN --> LLM

    CHECKOUT --> GATE
    GATE -->|APPROVED ONLY| PAYMENT
    PAYMENT --> RZP

    BUYER --> AUDIT
    CATALOG --> AUDIT
    CHECKOUT --> AUDIT
    GATE --> AUDIT
    RZP --> AUDIT

    AUDIT --> DB
    AUDIT -.->|WebSocket Stream| UI
```

---

## 4. Multi-Agent System & Responsibility Boundaries

Vyapar Gate uses **independent, bounded agent modules** rather than a single monolithic prompt:

| Component | Nature | Role & Authority |
| :--- | :--- | :--- |
| **Buyer Agent** | Local AI (`Qwen/Qwen3-8B`) | Searches catalog, inspects specs, selects items, builds `CheckoutIntent`. **Cannot execute payments.** |
| **Catalog Agent** | Deterministic / Local AI | Read-only product exploration, fuzzy search, and inventory checks. |
| **Checkout Agent** | Deterministic Orchestrator | Validates SKU, quantity, stock, total paise, calls Gatekeeper, and dispatches approved orders. |
| **Upsell Agent** | Local AI / Co-Occurrence | Suggests complementary items based on merchant graph. **Cannot modify cart.** |
| **Campaign Agent** | Local AI / Templated | Analyzes cart abandonment and dispatches approved communication templates. |
| **Gatekeeper** | **100% Deterministic Policy Engine** | **Authoritative.** Enforces whitelist, session cap, velocity limit, budget, and discount ceiling. |
| **Approved Payment Service**| Secure Gateway Boundary | Calls Razorpay Test Mode **only when passed an approved GateDecision.** |
| **Audit Service** | Append-Only Immutable Log | Records every intent, decision, check matrix, and order with real-time WebSocket broadcast. |

---

## 5. Deterministic Gatekeeper Policies

Every proposed action must satisfy 8 deterministic merchant constraints:

1. **SKU Whitelist**: Product must be an active, whitelisted merchant SKU.
2. **Session Spending Cap**: Total per order/session cannot exceed **₹10,000** (`1,000,000 paise`).
3. **Velocity Limit**: Rolling 10-minute volume cannot exceed **₹30,000** (`3,000,000 paise`).
4. **Max Quantity**: Requested quantity cannot exceed product's per-order limit (e.g. max 5).
5. **Stock Availability**: Requested quantity must be $\le$ live inventory stock.
6. **Budget Ceiling**: Total order amount in paise cannot exceed buyer's stated budget.
7. **Discount Ceiling**: Requested discount cannot exceed merchant maximum of **10%**.
8. **Agent Permission Boundary**: Agent must have explicit permission for the requested action.

*All monetary values are calculated strictly using integer paise (1 INR = 100 paise) to prevent floating-point inaccuracy.*

---

## 6. Fault Tolerance, Idempotency & Gateway Timeout

Vyapar Gate prevents duplicate charges through structural idempotency:

```text
Incoming Checkout Intent (intent_id, receipt)
                  │
                  ▼
         Check Local SQLite
                  │
         ┌────────┴────────┐
         ▼                 ▼
   Existing Order?       No Order
   [CREATED / HELD]        │
         │                 ▼
   Return Existing    Gatekeeper
   Order Record       [Deterministic Approval]
   (No Duplicate)          │
                           ▼
                    Approved Payment
                    [Razorpay Test Mode]
```

### Gateway Timeout Simulation (`failure_mode = true`):
1. Artificial gateway delay triggers simulated timeout.
2. Order status safely transitions to **`HELD`**.
3. Gatekeeper quarantines transaction; audit logs `razorpay_timeout`.
4. Subsequent retry detects existing `intent_id` and resolves idempotently without double-debit.

---

## 7. Local Model Configuration

Vyapar Gate supports configurable local model runtimes:

```env
# Local AI Configuration (.env)
MODEL_NAME="Qwen/Qwen3-8B"
MODEL_PATH=""
MODEL_BACKEND="local"          # Options: "vllm", "ollama", "transformers", "local"
MODEL_DEVICE="auto"            # Options: "cuda", "mps", "cpu", "auto"
LOCAL_LLM_URL="http://127.0.0.1:8001"
```

### Downloading Models Locally:
To serve via local vLLM:
```bash
# Download weights from Hugging Face CLI
huggingface-cli download Qwen/Qwen3-8B --local-dir ./models/Qwen3-8B

# Start local vLLM model server
python -m vllm.entrypoints.openai.api_server \
  --model ./models/Qwen3-8B \
  --port 8001 \
  --device cuda
```

The application detects host hardware (NVIDIA CUDA GPU, Apple Silicon Metal MPS, or CPU) and exposes live status on `GET /api/system/model`.

---

## 8. Interactive Demo Scenarios

The dashboard includes 4 one-click interactive demo scenarios:

1. **Scenario 1: Normal Purchase**
   - User: *"Find me a blue cotton kurta under ₹2,000."*
   - Local AI searches catalog, selects SKU-001 (`₹1,299`), and constructs checkout intent.
   - Gatekeeper approves; Razorpay Test Mode order is generated (`order_...`).
   
2. **Scenario 2: Budget Violation**
   - User: *"Buy a blue cotton kurta with ₹1,000 budget."*
   - Kurta costs `₹1,299`. Gatekeeper rejects: `Cart total ₹1,299.00 exceeds buyer budget ₹1,000.00`. Razorpay is never called.

3. **Scenario 3: Discount Violation**
   - Upsell Agent requests 25% bundle discount on Genuine Leather Wallet.
   - Gatekeeper rejects: `Requested discount 25.0% exceeds merchant ceiling of 10%`.

4. **Scenario 4: Gateway Timeout + Idempotent Retry**
   - Timeout simulation active $\rightarrow$ Razorpay times out $\rightarrow$ Order quarantined in **`HELD`** state.
   - Retry triggered $\rightarrow$ Idempotency verifies existing order $\rightarrow$ Duplicate creation prevented.

---

## 9. Quickstart & Installation

### Prerequisites
- Python 3.10+
- Node.js 18+ & npm

### Setup Backend:
```bash
# 1. Create and activate Python virtual environment
python3 -m venv .venv
source .venv/bin/activate

# 2. Install backend dependencies
pip install -r backend/requirements.txt

# 3. Initialize & seed SQLite database
python backend/database/seed.py

# 4. Start FastAPI server
uvicorn backend.main:app --reload --port 8000
```

### Setup Frontend:
```bash
# In another terminal:
cd frontend
npm install
npm run dev
```

Visit the dashboard at **`http://localhost:5173`**.

---

## 10. Running the Test Suite

Execute the comprehensive 18-test automated test suite:

```bash
.venv/bin/pytest backend/tests/ -v
```

Test coverage includes:
- Gatekeeper SKU whitelist, session cap, velocity limit, discount ceiling, and budget validation.
- Checkout orchestration & stock limit enforcement.
- Idempotency & duplicate charge prevention.
- Simulated gateway timeout & HELD order recovery.
- Local LLM tool-calling and offline agent reasoning.
- Full end-to-end FastAPI endpoint integration.

---

## 11. Protocol Disclosure

> **Protocol Disclaimer:** This MVP models the shape of agentic commerce protocols using self-defined JSON contracts. It does not claim official ACP/AP2 protocol compliance.
