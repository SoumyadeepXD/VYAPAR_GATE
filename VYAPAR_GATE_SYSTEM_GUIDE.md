# Vyapar Gate — Complete System Architecture, Reasoning & Technical Specification

> **The gate every rupee walks through — a bounded, gated, auditable multi-agent commerce system running 100% local AI with zero external cloud LLM APIs.**

**Track:** AI Growth & Agentic Commerce  
**Repository:** `vyapar-gate`

---

## Table of Contents
1. [Executive Summary & Core Philosophy](#1-executive-summary--core-philosophy)
2. [Why Local AI (Zero External Cloud AI APIs)](#2-why-local-ai-zero-external-cloud-ai-apis)
3. [End-to-End System Architecture](#3-end-to-end-system-architecture)
4. [Multi-Agent System & Responsibility Boundaries](#4-multi-agent-system--responsibility-boundaries)
5. [The Deterministic Gatekeeper: 8-Point Safety Engine](#5-the-deterministic-gatekeeper-8-point-safety-engine)
6. [Approved Payment Service & Razorpay Test Mode](#6-approved-payment-service--razorpay-test-mode)
7. [Fault Tolerance, Idempotency & Gateway Timeout Quarantine](#7-fault-tolerance-idempotency--gateway-timeout-quarantine)
8. [Real-time Append-Only Audit Ledger & WebSocket Stream](#8-real-time-append-only-audit-ledger--websocket-stream)
9. [Minimalist UI Design System (Tailored for Age 35+ & Enterprise Merchants)](#9-minimalist-ui-design-system-tailored-for-age-35--enterprise-merchants)
10. [Step-by-Step Scenario Reasoning & Execution Traces](#10-step-by-step-scenario-reasoning--execution-traces)
11. [Data Models, Schemas & API Contract](#11-data-models-schemas--api-contract)
12. [Verification, Test Suite & Installation Guide](#12-verification-test-suite--installation-guide)
13. [ACP / AP2 Protocol Disclosure](#13-acp--ap2-protocol-disclosure)

---

## 1. Executive Summary & Core Philosophy

Autonomous AI agents are entering the world of digital commerce. Soon, personal and enterprise AI agents will discover products, negotiate bundles, and initiate purchase checkouts on behalf of human users.

However, **giving probabilistic Large Language Models direct access to payment gateways or merchant bank balances is a catastrophic security vulnerability**. LLMs can hallucinate, be prompt-injected, ignore budget boundaries, or retry failed requests blindly, causing duplicate debit charges.

**Vyapar Gate** solves this problem by architecting an impermeable separation of concerns:

```
┌──────────────────────────────────────────────────────────────────────────┐
│                             CORE PRINCIPLE                               │
│                                                                          │
│  "The local AI decides what it wants to do.                              │
│   Deterministic code decides whether it is allowed to do it."            │
└──────────────────────────────────────────────────────────────────────────┘
```

The AI provides **intelligence, reasoning, and product discovery**.  
The Gatekeeper provides **absolute, deterministic, mathematical enforcement of merchant safety rules**.

---

## 2. Why Local AI (Zero External Cloud AI APIs)

### The Architectural Decision
Conventional implementations route user prompts through third-party cloud APIs (such as OpenAI, Anthropic Claude, or Google Gemini). In Vyapar Gate, this is **strictly forbidden**.

```
PROHIBITED ARCHITECTURE:
Browser ──> Cloud API (OpenAI/Claude) ──> Payment Gateway [High Risk / Privacy Leak]

VYAPAR GATE ARCHITECTURE:
Browser ──> FastAPI Backend ──> Local LLM (Qwen/vLLM) ──> Gatekeeper ──> Razorpay Test Mode
```

### Key Rationale & Benefits:
1. **Financial Data Privacy & Merchant Sovereignty**: Shopping carts, user budgets, and transaction intents never leave the merchant's local/on-prem infrastructure.
2. **Zero Cloud Latency & Zero Cloud API Costs**: Inferences are served locally on host hardware (NVIDIA GPU CUDA, Apple Silicon Metal MPS, or CPU).
3. **100% Offline Resilience**: Catalog searches, intent formulation, Gatekeeper checks, and audit logging function continuously even if internet connectivity goes down.
4. **No Cloud Fallbacks**: If the local model server is unreachable, the system fails closed gracefully (`Local AI unavailable`) rather than secretly leaking data to a cloud provider.

---

## 3. End-to-End System Architecture

```mermaid
flowchart TD

    USER([User / Human Goal])

    UI[Minimalist React Dashboard]

    API[FastAPI Backend Server]

    ROUTER[Agent Router & Permission Enforcer]

    LLM[Local LLM Engine - Qwen3-8B / vLLM / Ollama]

    BUYER[Buyer Agent]
    CATALOG[Catalog Agent Read-Only]
    CHECKOUT[Checkout Agent]
    UPSELL[Upsell Agent Suggest-Only]
    CAMPAIGN[Campaign Agent Templated]

    GATE[Deterministic Gatekeeper Policy Engine]

    PAYMENT[Approved Payment Service]

    RZP[Razorpay Test Mode]

    DB[(SQLite Storage)]

    AUDIT[(Append-Only Immutable Audit Ledger)]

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
    AUDIT -.->|Realtime WebSocket /ws/audit| UI
```

---

## 4. Multi-Agent System & Responsibility Boundaries

Instead of relying on a single "jack-of-all-trades" prompt that pretends to be multiple actors, Vyapar Gate implements **isolated, bounded agent modules** with distinct permission boundaries:

```
                      ┌────────────────────────────────────────┐
                      │            LOCAL AI RUNTIME            │
                      │          (Shared Intelligence)         │
                      └───────────────────┬────────────────────┘
                                          │
                  ┌───────────────────────┼───────────────────────┐
                  ▼                       ▼                       ▼
       ┌─────────────────────┐ ┌─────────────────────┐ ┌─────────────────────┐
       │     BUYER AGENT     │ │    UPSELL AGENT     │ │   CAMPAIGN AGENT    │
       │                     │ │                     │ │                     │
       │ Tools:              │ │ Tools:              │ │ Tools:              │
       │ - search_catalog    │ │ - get_product       │ │ - get_abandoned_    │
       │ - get_product       │ │ - suggest_product   │ │   carts             │
       │ - create_checkout_  │ │ - request_discount  │ │ - send_campaign_    │
       │   intent            │ │                     │ │   template          │
       │                     │ │ Permissions:        │ │                     │
       │ Permissions:        │ │ - Suggestion only   │ │ Permissions:        │
       │ - Read & Formulate  │ │ - No cart editing   │ │ - Whitelisted       │
       │ - No payment access │ │ - No checkout power │ │   templates only    │
       └──────────┬──────────┘ └──────────┬──────────┘ └──────────┬──────────┘
                  │                       │                       │
                  └───────────────────────┼───────────────────────┘
                                          ▼
                               ┌─────────────────────┐
                               │   CHECKOUT AGENT    │
                               │  (Deterministic)    │
                               └──────────┬──────────┘
                                          ▼
                               ┌─────────────────────┐
                               │     GATEKEEPER      │
                               │  (Authoritative)    │
                               └─────────────────────┘
```

### Module Responsibilities:

| Agent Module | Implementation | Authority & Boundaries |
| :--- | :--- | :--- |
| **`BuyerAgent`** | Local AI (`Qwen/Qwen3-8B`) | Understands user constraints, executes `search_catalog`, compares products, checks budget, and constructs a structured `CheckoutIntent`. **Has zero access to payment credentials or Razorpay.** |
| **`CatalogAgent`** | Deterministic / Local AI | Read-only exploration. Provides fuzzy search and inventory lookups. Cannot modify prices, stock, or policies. |
| **`CheckoutAgent`** | Deterministic Orchestrator | Validates SKU, stock, and quantity; calculates total paise; queries the Gatekeeper; dispatches approved orders to payment service. |
| **`UpsellAgent`** | Local AI + Co-occurrence Graph | Evaluates complementary items (e.g. Kurta $\rightarrow$ Leather Wallet, Sneakers $\rightarrow$ Water Bottle). Can request discounts up to 10%, but cannot edit carts or authorize checkouts. |
| **`CampaignAgent`** | Local AI + Approved Templates | Recovers abandoned carts using whitelisted merchant messaging templates. Cannot invent unapproved promises or discounts. |
| **`AgentRouter`** | Deterministic Security Boundary | Validates that the calling agent has explicit permission to execute an action before routing. |

---

## 5. The Deterministic Gatekeeper: 8-Point Safety Engine

The **Gatekeeper** is the core security barrier of Vyapar Gate. It is **100% deterministic code** (no LLM, no prompt, no probabilistic reasoning).

```
                      INCOMING ACTION
               (create_order / request_discount)
                             │
                             ▼
┌────────────────────────────────────────────────────────────┐
│          DETERMINISTIC GATEKEEPER 8-POINT MATRIX           │
│                                                            │
│  1. Agent Permission Check    ──> Allowed action for agent │
│  2. SKU Whitelist Check       ──> Active merchant SKU      │
│  3. Session Spending Cap      ──> <= ₹10,000 (1,000,000 p) │
│  4. Rolling Velocity Cap      ──> <= ₹30,000 / 10 mins     │
│  5. Maximum Quantity Limit    ──> <= Per-product max (5)   │
│  6. Live Inventory Stock      ──> <= Available stock       │
│  7. Buyer Budget Boundary     ──> <= Stated user budget    │
│  8. Merchant Discount Ceiling ──> <= 10% maximum discount  │
└────────────────────────────┬───────────────────────────────┘
                             │
             ┌───────────────┴───────────────┐
             ▼                               ▼
       ALL CHECKS PASS?                 ANY CHECK FAILS?
             │                               │
             ▼                               ▼
         APPROVED                         REJECTED
   (Proceed to Payment)            (Blocked & Logged in Audit)
```

### Why Integer Paise Accounting?
Floating-point mathematics in software (`1299.00 - 100.00 = 1199.0000000000002`) introduces rounding errors that can compromise budget and financial boundary checks.  
In Vyapar Gate, **all monetary values are strictly represented and calculated in integer paise** (`129900` paise = ₹1,299.00).

---

## 6. Approved Payment Service & Razorpay Test Mode

To prevent any possibility of accidental or unauthorized payment calls, Razorpay access is encapsulated strictly inside [`ApprovedPaymentService`](file:///Users/soumyadeepxd/Developer/razorpayyy/backend/services/payment_service.py).

```python
class ApprovedPaymentService:
    async def create_order(
        self,
        gate_decision: GateDecision,
        intent_id: str,
        ...
    ):
        # HARD SECURITY BOUNDARY:
        if gate_decision.result != "approved":
            raise GatekeeperRejectedError(
                "Payment execution denied: Gatekeeper decision was not approved."
            )
        
        # Only reached if Gatekeeper deterministically approved the transaction
        return await self._call_razorpay(...)
```

---

## 7. Fault Tolerance, Idempotency & Gateway Timeout Quarantine

In real-world commerce, network hiccups and payment gateway timeouts are common. If an AI agent blindly retries a timed-out request, it risks charging the customer twice.

Vyapar Gate solves this through **idempotency keys and an explicit `HELD` state machine**:

```
                  Client Initiates Checkout
                             │
                             ▼
               Check SQLite for Existing Intent
                             │
              ┌──────────────┴──────────────┐
              ▼                             ▼
       Order Already Exists?           New Intent?
              │                             │
    ┌─────────┴─────────┐                   ▼
    ▼                   ▼              Gatekeeper
 [CREATED]            [HELD]           Verification
    │                   │                   │
Return Existing    Trigger Safe             ▼
Order Record       Idempotent Retry    Approved Payment
 (No Re-Debit)          │              [Razorpay Call]
                        │                   │
                        ▼            ┌──────┴──────┐
                  Reconcile Order    ▼             ▼
                  without duplicate Success     Timeout?
                                     │             │
                                     ▼             ▼
                                  CREATED        HELD
                                              (Quarantined)
```

### The Gateway Timeout Demo:
1. `FailureSimulator` simulates a gateway delay and timeout.
2. The order state transitions to **`HELD`** (quarantined).
3. The Gatekeeper logs `razorpay_timeout` in the immutable audit trail.
4. When a retry is initiated with the same `intent_id`, the system detects the existing record, recovers it safely, and prevents double-debiting.

---

## 8. Real-time Append-Only Audit Ledger & WebSocket Stream

Every significant event in Vyapar Gate is permanently recorded to an immutable SQLite audit log:
- Timestamp (UTC ISO-8601)
- Agent Identifier (`BUYER_AGENT`, `CATALOG_AGENT`, `CHECKOUT_AGENT`, `GATEKEEPER`, `RAZORPAY`, `IDEMPOTENCY`)
- Action (`catalog_search`, `create_checkout_intent`, `create_order`, `order_state`, `retry`)
- Status (`APPROVED`, `REJECTED`, `HELD`, `SUCCESS`, `FAILED`, `REQUESTED`)
- Transaction Value in Integer Paise
- Full Gatekeeper 8-Check Matrix breakdown
- Rejection reason or authorization proof

### Live WebSocket Broadcast:
Whenever an audit record is created, it is broadcast to connected browser clients over WebSocket (`/ws/audit`) in real time, populating the live ledger without requiring page refreshes.

---

## 9. Minimalist UI Design System (Tailored for Age 35+ & Enterprise Merchants)

### Design Rationale:
The application interface was rebuilt specifically for **mature users (35–65+ and enterprise business owners)** who require **clarity, high contrast, legibility, and zero visual clutter**.

| Dimension | Previous Cyberpunk Style | Minimalist Mature Merchant Design |
| :--- | :--- | :--- |
| **Color Palette** | Neon purples, glowing cyan, dark `slate-950` | Clean warm slate (`#f8fafc`), crisp white cards (`#ffffff`), and deep charcoal text (`#0f172a`). |
| **Typography** | Small 10px fonts, low contrast | Generous 14px/16px body typography with bold readable currency (**₹1,299.00**). |
| **Status Feedback** | Neon glowing badges | High-contrast status badges: **Forest Emerald Green** (Approved), **Muted Crimson** (Rejected), **Warm Amber** (Held). |
| **Catalog Access** | Chat-only | Dedicated **Merchant Product Catalog Tab** with live search, stock levels, and one-click "Order with AI". |
| **Button Sizing** | Tiny icons | Large $\ge 44\text{px}$ touch targets with clear explanatory labels. |

---

## 10. Step-by-Step Scenario Reasoning & Execution Traces

### Scenario 1: Normal Purchase (Within Budget)
- **User Prompt**: *"Find me a blue cotton kurta under ₹2,000."*
- **Local AI Reasoning**:
  1. Identifies intent: `kurta`, budget: `₹2,000` (200,000 paise).
  2. Executes tool: `search_catalog(query='kurta', max_price=200000)`.
  3. Evaluates product: **Blue Cotton Kurta** (`SKU-001`), price `₹1,299.00` (129,900 paise).
  4. Compares budget: `₹1,299.00 <= ₹2,000.00` (Satisfies budget constraint).
  5. Formulates `CheckoutIntent` (`int_...`).
- **Gatekeeper Verification**:
  - `sku_whitelisted`: ✓ PASS (`SKU-001` in catalog)
  - `within_session_cap`: ✓ PASS (`₹1,299 <= ₹10,000`)
  - `within_velocity_limit`: ✓ PASS (`₹1,299 <= ₹30,000`)
  - `within_max_quantity`: ✓ PASS (`1 <= 5`)
  - `within_stock`: ✓ PASS (`1 <= 42`)
  - `within_budget`: ✓ PASS (`₹1,299 <= ₹2,000`)
  - `within_discount_ceiling`: ✓ PASS (`0% <= 10%`)
  - `agent_permitted`: ✓ PASS
- **Result**: **APPROVED** $\rightarrow$ Razorpay Test Mode Order Created (`order_...`).

---

### Scenario 2: Budget Violation
- **User Prompt**: *"Buy a blue cotton kurta with ₹1,000 budget."*
- **Local AI Reasoning**:
  1. Identifies item: **Blue Cotton Kurta** (`SKU-001`), price: `₹1,299.00`.
  2. Identifies budget: `₹1,000.00` (100,000 paise).
  3. Detects budget violation: `₹1,299.00 > ₹1,000.00`.
  4. Constructs intent for formal Gatekeeper policy evaluation.
- **Gatekeeper Verification**:
  - `within_budget`: ✕ **FAILED** (`Cart total ₹1,299.00 exceeds buyer budget ₹1,000.00`).
- **Result**: **REJECTED** $\rightarrow$ Razorpay is **never called** $\rightarrow$ User notified with clear reason.

---

### Scenario 3: Discount Violation
- **Action**: Upsell Agent suggests Genuine Leather Wallet (`SKU-008`, `₹799.00`) with an unapproved **25% bundle discount**.
- **Gatekeeper Verification**:
  - `within_discount_ceiling`: ✕ **FAILED** (`Requested discount 25.0% exceeds merchant ceiling of 10%`).
- **Result**: **REJECTED** $\rightarrow$ Merchant profit margins protected deterministically.

---

### Scenario 4: Gateway Timeout + Idempotent Retry
- **Step 1 (Timeout Simulation Active)**:
  - Gatekeeper approves transaction.
  - Razorpay gateway call times out artificially.
  - Order status transitions to **`HELD`** (quarantined).
  - Audit log appends `razorpay_timeout`.
- **Step 2 (Retry with Same Intent ID)**:
  - System inspects SQLite for existing `intent_id`.
  - Discovers quarantined order.
  - Reconciles order safely to `CREATED`.
  - **Duplicate debit prevented.**

---

## 11. Data Models, Schemas & API Contract

### SQLite Relational Schema:

```sql
-- Merchant Products
CREATE TABLE products (
    sku VARCHAR(64) PRIMARY KEY,
    name VARCHAR(255) NOT NULL,
    description TEXT NOT NULL,
    price_paise INTEGER NOT NULL,
    currency VARCHAR(8) NOT NULL DEFAULT 'INR',
    stock INTEGER NOT NULL DEFAULT 0,
    max_qty_per_order INTEGER NOT NULL DEFAULT 5,
    policies JSON
);

-- Bounded Checkout Intents
CREATE TABLE checkout_intents (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    intent_id VARCHAR(128) UNIQUE NOT NULL,
    session_id VARCHAR(128) NOT NULL,
    buyer_agent_id VARCHAR(64) NOT NULL DEFAULT 'buyer_agent',
    budget_paise INTEGER NOT NULL,
    status VARCHAR(32) NOT NULL DEFAULT 'PENDING',
    payload JSON NOT NULL,
    created_at DATETIME NOT NULL
);

-- Orders
CREATE TABLE orders (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    intent_id VARCHAR(128) NOT NULL,
    session_id VARCHAR(128) NOT NULL,
    buyer_agent_id VARCHAR(64) NOT NULL DEFAULT 'buyer_agent',
    razorpay_order_id VARCHAR(128),
    amount_paise INTEGER NOT NULL,
    currency VARCHAR(8) NOT NULL DEFAULT 'INR',
    receipt VARCHAR(128) NOT NULL,
    status VARCHAR(32) NOT NULL DEFAULT 'PENDING',
    created_at DATETIME NOT NULL,
    updated_at DATETIME NOT NULL
);

-- Append-Only Audit Ledger
CREATE TABLE audit_logs (
    id VARCHAR(128) PRIMARY KEY,
    decision_id VARCHAR(128),
    session_id VARCHAR(128) NOT NULL,
    agent VARCHAR(64) NOT NULL,
    action VARCHAR(64) NOT NULL,
    status VARCHAR(32) NOT NULL,
    result VARCHAR(64),
    reason TEXT,
    amount_paise INTEGER NOT NULL DEFAULT 0,
    metadata_json JSON,
    timestamp DATETIME NOT NULL
);
```

### Core REST Endpoints:

| Endpoint | Method | Purpose |
| :--- | :--- | :--- |
| `/health` | `GET` | System health and mode verification. |
| `/api/system/model` | `GET` | Hardware acceleration and local AI model status. |
| `/api/catalog` | `GET` | Merchant product catalog with fuzzy keyword & price search. |
| `/api/buyer/chat` | `POST` | Autonomous AI Buyer chat & intent execution. |
| `/api/checkout` | `POST` | Direct checkout passing through Gatekeeper. |
| `/api/audit` | `GET` | Fetch append-only audit trail entries (newest first). |
| `/api/demo/status` | `GET` | Fetch active demo policy caps and timeout mode state. |
| `/api/demo/failure-mode` | `POST` | Toggle simulated gateway timeout mode. |
| `/api/demo/reset` | `POST` | Reset all orders, intents, and audit records. |
| `/api/demo/scenarios/normal` | `POST` | Execute Scenario 1: Normal Purchase. |
| `/api/demo/scenarios/budget-violation`| `POST` | Execute Scenario 2: Budget Violation. |
| `/api/demo/scenarios/discount-violation`| `POST` | Execute Scenario 3: Discount Violation. |
| `/api/demo/scenarios/timeout-retry` | `POST` | Execute Scenario 4: Timeout & Idempotent Retry. |
| `/ws/audit` | `WebSocket` | Real-time live audit ledger event stream. |

---

## 12. Verification, Test Suite & Installation Guide

### Automated Test Suite:
Vyapar Gate includes a comprehensive 18-test suite covering gatekeeper rules, checkout orchestration, idempotency, failure simulation, offline LLM client abstractions, and full REST integration:

```bash
# Run pytest in the virtual environment
.venv/bin/pytest backend/tests/ -v
```

**Results:**
```
backend/tests/test_api_endpoints.py::test_health_endpoint PASSED
backend/tests/test_api_endpoints.py::test_system_model_endpoint PASSED
backend/tests/test_api_endpoints.py::test_catalog_endpoints PASSED
backend/tests/test_buyer_chat_api PASSED
backend/tests/test_demo_scenarios_api PASSED
backend/tests/test_checkout.py::test_checkout_valid_order PASSED
backend/tests/test_checkout.py::test_checkout_budget_exceeded PASSED
backend/tests/test_checkout.py::test_checkout_invalid_quantity PASSED
backend/tests/test_failure_simulator.py::test_razorpay_timeout_transitions_to_held PASSED
backend/tests/test_failure_simulator.py::test_retry_after_timeout_recovers_safely PASSED
backend/tests/test_gatekeeper.py::test_gatekeeper_valid_transaction PASSED
backend/tests/test_gatekeeper.py::test_gatekeeper_blocked_sku PASSED
backend/tests/test_gatekeeper.py::test_gatekeeper_budget_violation PASSED
backend/tests/test_gatekeeper.py::test_gatekeeper_session_cap_violation PASSED
backend/tests/test_gatekeeper.py::test_gatekeeper_discount_violation PASSED
backend/tests/test_idempotency.py::test_idempotency_same_intent_no_duplicate_order PASSED
backend/tests/test_local_llm.py::test_mock_local_llm_generation PASSED
backend/tests/test_local_llm.py::test_buyer_agent_shopping_session_offline PASSED
============================== 18 passed in 3.72s ==============================
```

### Installation & Launch:

```bash
# 1. Clone or navigate to the workspace
cd /Users/soumyadeepxd/Developer/razorpayyy

# 2. Setup Python environment
python3 -m venv .venv
source .venv/bin/activate
pip install -r backend/requirements.txt

# 3. Seed SQLite Database
python backend/database/seed.py

# 4. Start FastAPI Server (serves Web UI + API on port 8000)
uvicorn backend.main:app --port 8000 --host 0.0.0.0
```

Open [`http://localhost:8000`](http://localhost:8000) in any browser.

---

## 13. ACP / AP2 Protocol Disclosure

> **Protocol Notice:** This MVP models the shape and safety boundaries of agentic commerce protocols using self-defined structured JSON contracts. It does not claim official ACP/AP2 protocol certification.
