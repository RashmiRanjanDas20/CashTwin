# CashTwin

## Consent-Based MSME Cash-Flow Digital Twin for Invoice Risk & Working-Capital Resilience

CashTwin is a financial-planning platform designed for micro and small enterprises (MSMEs). It transforms consented financial data such as invoices, receivables, recurring expenses, and payment history into a cash-flow digital twin of the business.

The platform helps MSMEs understand their financial position, forecast future liquidity, identify financial risks, simulate adverse scenarios, and compare practical working-capital options with clear costs and explainable outcomes.

CashTwin is designed as a decision-support platform, not an automatic lending or credit-decision system.

---

## The Problem

Micro and small enterprises often manage financial information across invoices, receivables, expenses, and payment records.

This makes it difficult to:

- Understand the actual cash position of the business.
- Forecast upcoming liquidity gaps.
- Identify delayed-payment risk.
- Detect excessive dependence on a single customer.
- Understand the impact of unexpected revenue or expense changes.
- Compare possible working-capital actions before taking a decision.

A business may therefore recognize a cash-flow problem only after it has already become difficult to manage.

---

## Our Solution

CashTwin creates a consent-based cash-flow digital twin from confirmed financial data.

The platform follows this workflow:

**Financial Data → Data Confirmation → Digital Twin → Forecast & Risk → Stress Lab → Decision Support → Ask CashTwin**

The objective is to move MSMEs from reactive financial management toward proactive cash-flow planning.

---

## Key Features

### 1. Cash-Flow Digital Twin

CashTwin combines confirmed business data including:

- Customers
- Invoices
- Receivables
- Recurring expenses
- Payment history

Users can review, correct, or remove imported records before confirming the data used by the financial model.

### 2. 90-Day Cash-Flow Forecast

The platform projects the expected future cash position and highlights potential liquidity problems.

The forecast provides visibility into:

- Projected cash position
- Expected inflows and outflows
- Minimum projected cash
- Liquidity gaps
- Cash position below the defined safe threshold

### 3. Risk & Resilience Analysis

CashTwin provides a broader financial-risk view using indicators such as:

- Resilience Score
- Liquidity Buffer
- Projected Liquidity Gap
- Customer Concentration
- Payment Reliability
- Shock Tolerance
- Delayed Payment Risk

This allows the business owner to understand the factors contributing to financial vulnerability.

### 4. Stress Lab

The Stress Lab allows users to simulate adverse business conditions and compare them against a baseline scenario.

Scenarios can include:

- Payment delays
- Revenue shocks
- Expense shocks

The platform shows how these changes affect projected cash flow, liquidity gaps, and resilience.

### 5. Decision Support

Once a financial risk is identified, CashTwin allows users to compare practical planning options.

Examples include:

- Expense reduction
- Supplier-term negotiation
- Receivable acceleration
- Invoice financing
- Working-capital options

Options can be compared using estimated cost, projected cash-flow impact, and expected effect on the financial position.

### 6. Ask CashTwin

Ask CashTwin allows users to interact with their financial model using natural language.

Users can ask questions such as:

- Why is my liquidity risk high?
- Which customer represents the largest share of my outstanding receivables?
- What is causing my projected cash-flow gap?
- How does the current scenario affect my resilience?

The assistant explains the financial situation using the verified CashTwin context.

---

## Working Methodology

1. Financial data is provided with user consent.
2. The data is validated and presented for review.
3. Users can correct or remove inaccurate records.
4. Confirmed data is used to create the cash-flow digital twin.
5. The digital twin generates a 90-day cash-flow forecast.
6. Risk and resilience indicators are calculated.
7. Stress scenarios can be simulated.
8. Financial planning options can be compared.
9. Ask CashTwin provides explanations and answers based on the financial model.

---

## High-Level Architecture

**Financial Data**

Invoices • Receivables • Expenses • Payment History

↓

**Validation & User Confirmation**

↓

**Cash-Flow Digital Twin**

↓

**Forecast + Risk Analysis**

↓

**Stress Lab**

↓

**Decision Support**

↓

**Ask CashTwin**

---

## Technology Stack

### Frontend

- React
- TypeScript
- Vite

### Backend & Database

- Supabase
- PostgreSQL
- Row Level Security (RLS)

### AI

- Gemini API

### Security

- Authentication
- Authorization
- Row Level Security
- Business-level data isolation
- Secure API secrets
- Input validation
- Safe error handling

---

## Security & Privacy

CashTwin is designed around secure and consent-based handling of business financial information.

The prototype incorporates security considerations including:

- Authentication
- Authorization
- Row Level Security (RLS)
- Business-level isolation
- Secure API secrets
- Protected AI API keys
- Input validation
- Safe error handling
- API abuse considerations
- Dependency and security scanning
- Prevention of sensitive-data leakage

Financial data is intended to remain isolated within the authorized business context.

---

## Explainable Decision Support

CashTwin does not make automatic lending or credit decisions.

Instead, the platform:

- Explains identified financial risks.
- Shows the effect of simulated scenarios.
- Provides transparent planning options.
- Displays estimated costs and projected effects.
- Allows users to verify and correct their financial data.
- Keeps the final decision with the business owner.

---

## Prototype Status

**Working Prototype / Proof of Concept**

The current prototype demonstrates the complete workflow from financial-data input to financial planning:

**Data → Confirmation → Digital Twin → Forecast → Risk → Stress Testing → Decision Support → Ask CashTwin**

The prototype is designed to demonstrate the practical feasibility of the proposed solution rather than merely presenting a conceptual model.

---

## Impact

CashTwin aims to help MSMEs:

- Improve cash-flow visibility.
- Detect financial risks earlier.
- Prepare for delayed customer payments.
- Understand customer concentration.
- Test potential business shocks.
- Make more informed working-capital decisions.
- Build stronger financial resilience.

Improved financial planning can help micro and small enterprises operate more sustainably and contribute to a stronger and more resilient MSME ecosystem.

---

## Scalability & Future Scope

CashTwin can be expanded through:

- Accounting and ERP integrations.
- Additional consent-based financial data sources.
- Industry-specific financial models.
- Improved forecasting using larger historical datasets.
- Additional stress-test scenarios.
- Expanded working-capital planning workflows.
- Integration with broader MSME financial ecosystems.

The long-term objective is to provide a scalable financial-intelligence layer that helps MSMEs move from historical reporting toward proactive financial planning.

---

## Important Product Principle

CashTwin is built around user control, transparency, and explainability.

The platform does not attempt to replace the business owner's judgement.

Instead, it provides the financial information, projections, risk signals, simulations, and options required to help the owner make a better-informed decision.

---

## Research & References

The project is informed by research and policy material related to MSMEs, delayed payments, receivables, working capital, and financial resilience.

Key references include:

- Ministry of MSME — Annual Report 2025–26
- World Bank — RAMP / MSME Performance
- World Bank — RAMP Programme for MSMEs in India
- MSME Samadhaan
- Reserve Bank of India — Financial Literacy for Entrepreneurs
- World Bank — India Enterprise Survey

---

## Team

**Team:** FinTwin

**Institution:** SOA University

**Event:** SOA Ideathon 2026 / Smart India Hackathon 2026

---

## Disclaimer

CashTwin is a financial-planning and decision-support prototype.

It does not:

- Automatically approve loans.
- Make automatic lending decisions.
- Guarantee financial outcomes.
- Replace professional financial advice.

Financial options and simulations presented by the platform should be reviewed by the business owner before taking action.

---

## Project Status

**CashTwin — Working Prototype**

Developed for the SOA Ideathon 2026 / Smart India Hackathon 2026 ecosystem.

> **From financial data to foresight — CashTwin helps MSMEs see the cash-flow problems before they become crises.**
