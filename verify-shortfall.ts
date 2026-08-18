import { buildDigitalTwin, type TwinInput } from "./src/lib/twin/engine";
import { buildForecast } from "./src/lib/twin/risk";

function makeInput(scenario?: { paymentDelayDays: number; revenueShockPercent: number; expenseShockPercent: number }): TwinInput {
  return {
    businessId: "test",
    currency: "INR",
    asOf: "2026-07-01",
    horizonDays: 120,
    openingCash: 600000,
    openingCashDate: "2026-07-01",
    safeCashThreshold: 200000,
    customers: [{ id: "c1", name: "Customer A", payment_terms_days: 30 }],
    invoices: [
      {
        id: "inv1",
        customer_id: "c1",
        invoice_number: "INV-001",
        amount: 300000,
        issue_date: "2026-07-01",
        due_date: "2026-07-15",
        paid_date: null,
        status: "outstanding",
        expected_payment_date: null,
      },
      {
        id: "inv2",
        customer_id: "c1",
        invoice_number: "INV-002",
        amount: 800000,
        issue_date: "2026-07-01",
        due_date: "2026-08-15",
        paid_date: null,
        status: "outstanding",
        expected_payment_date: null,
      },
    ],
    receivables: [],
    expenses: [
      {
        id: "e1",
        name: "Rent",
        amount: 500000,
        frequency: "one_time",
        category: null,
        next_due_date: "2026-07-20",
        is_active: true,
      },
      {
        id: "e2",
        name: "Payroll",
        amount: 900000,
        frequency: "one_time",
        category: null,
        next_due_date: "2026-09-01",
        is_active: true,
      },
    ],
    payments: [],
    scenario,
  };
}

function print(label: string, input: TwinInput) {
  const twin = buildDigitalTwin(input);
  const forecast = buildForecast(twin);
  console.log(`\n=== ${label} ===`);
  console.log("available:", forecast.available);
  console.log("expectedInflows:", forecast.expectedInflows);
  console.log("expectedOutflows:", forecast.expectedOutflows);
  console.log("lowest:", forecast.lowest);
  console.log("gapDate:", forecast.gapDate);
  console.log("gapBalance:", forecast.gapBalance);
  console.log("shortfall:", forecast.shortfall);
  console.log("daysBelowThreshold:", forecast.daysBelowThreshold);
}

// 1. Baseline: lowest above threshold → shortfall = 0
print("Baseline (lowest above threshold)", makeInput());

// 2. Stressed: lowest below threshold → shortfall = threshold - lowest.balance
print(
  "Stressed (lowest below threshold)",
  makeInput({ paymentDelayDays: 60, revenueShockPercent: -30, expenseShockPercent: +20 }),
);

// 3. Edge: lowest exactly at threshold → shortfall = 0
const edgeInput = makeInput();
edgeInput.openingCash = 200000;
edgeInput.safeCashThreshold = 200000;
edgeInput.expenses = [];
edgeInput.invoices = [];
print("Edge: lowest equals threshold", edgeInput);

// 4. Edge: lowest above threshold → shortfall = 0
const aboveInput = makeInput();
aboveInput.openingCash = 300000;
aboveInput.safeCashThreshold = 200000;
aboveInput.expenses = [];
aboveInput.invoices = [];
print("Edge: lowest above threshold", aboveInput);
