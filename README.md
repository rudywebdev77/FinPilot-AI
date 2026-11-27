# FinPilot AI — AI-Powered Accounting Management SaaS

**FinPilot AI** is a professional, modern, fully functional AI-powered Accounting Management and Accounts Payable SaaS platform inspired by the UX design and operational paradigms of **Ramp** (analytics & card UI), **BILL** (AP workflows & 2-way PO matching), and **Dext** (OCR capture & split-view verification).

---

## Key Features & Core Modules

### 1. Dext-Inspired AI Invoice Capture & Document Ingestion
- Upload **PDF**, **PNG**, and **JPG** invoices.
- Automated OCR and OpenAI structured data extraction (`gpt-4o`) with smart heuristic fallback for zero downtime.
- Split-screen review interface: View original document alongside interactive, editable line items, taxes, dates, and vendor information.

### 2. BILL-Inspired Purchase Order Matching & Discrepancy Engine
- Automated 2-way matching comparing invoice amounts and line items against open Purchase Orders.
- **Built-in Demo Discrepancy**: Demonstrates **PO-2024-001** ($5,000.00 authorized) against **INV-8821** ($5,500.00 billed) with an explicit **+$500.00 discrepancy** flagged and explained.
- Automatic escalation of any PO discrepancy directly to the **Senior Approver**.

### 3. Multi-Tiered Configurable Approval Workflow Matrix
- **Tier 1 (Under $1,000)**: Department Manager
- **Tier 2 ($1,000 – $5,000)**: Finance Director
- **Tier 3 (Above $5,000)**: Senior VP / Senior Approver
- **Exception Rule**: Any invoice with a PO discrepancy requires Senior Approver review regardless of amount.
- Real-time immutable audit history logging who reviewed, approved, or rejected with comments.

### 4. Grounded AI Financial Assistant
- Natural language chatbot directly connected to live MongoDB accounting ledger records (Zero Hallucination Policy).
- Answers questions with actual figures, e.g.:
  - *"How much do we owe vendors this month?"*
  - *"Which invoices are overdue?"*
  - *"Which vendors have duplicate invoices?"*
  - *"Which invoices are waiting for approval?"*
  - *"Explain the $500 discrepancy on PO-2024-001."*

### 5. Ramp-Inspired Real-Time Analytics & Financial Reports
- Real-time KPI summary cards: Total Payables, Pending Approvals, PO Discrepancies, Overdue Balances, Duplicate Flags.
- Interactive spending trend area charts (Recharts).
- Vendor-wise payable distribution, tax summaries, and one-click CSV export.

---

## Demo Accounts & 1-Click Role Switcher

FinPilot AI includes a prominent **Role Switcher** widget in the top navigation header and on the login page for instant testing across all roles:

| Role | Name | Email | Approval Authority |
| :--- | :--- | :--- | :--- |
| **System Admin** | Alex Vance | `admin@finpilot.ai` | Full administrative controls, audit rules, overrides |
| **Staff Accountant** | Rachel Green | `accountant@finpilot.ai` | Upload invoices, run OCR extractions, match POs |
| **Department Manager** | Marcus Sterling | `manager@finpilot.ai` | Approvals under $1,000 without discrepancies |
| **Finance Director** | Sarah Chen | `finance@finpilot.ai` | Approvals between $1,000 and $5,000 without discrepancies |
| **Senior Approver** | David Montgomery | `senior@finpilot.ai` | High-value (> $5,000) & all PO Discrepancies |

> **Universal Demo Password:** `Demo1234!`

---

## Getting Started

### 1. Installation
```bash
npm install
```

### 2. Configure Environment
Copy `.env.example` to `.env.local`:
```bash
cp .env.example .env.local
```
Add your optional `OPENAI_API_KEY` and `MONGODB_URI` (Atlas).
*Note: If no MongoDB Atlas URI is provided, FinPilot AI automatically utilizes its built-in in-memory dual-engine store, guaranteeing 100% functionality without setup barriers.*

### 3. Initialize Demo Scenario
```bash
npm run seed
```

### 4. Start Development Server
```bash
npm run dev
```
Open [http://localhost:3000](http://localhost:3000) in your browser.
