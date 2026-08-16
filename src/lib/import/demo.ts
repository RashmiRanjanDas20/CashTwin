import type { DatasetKey, ImportRow } from "./datasets";

function iso(base: Date, offsetDays: number): string {
  const d = new Date(base.getTime() + offsetDays * 86400000);
  return d.toISOString().slice(0, 10);
}

const CUSTOMERS: Array<[string, string, number, string]> = [
  ["Meridian Auto Components", "R. Iyer", 45, "medium"],
  ["Sundar Textiles", "K. Sundar", 30, "low"],
  ["Nova Packaging LLP", "A. Fernandes", 60, "high"],
  ["Kaveri Electricals", "S. Rao", 30, "low"],
  ["Trident Engineering Works", "P. Dhar", 45, "medium"],
  ["Bluewave Logistics", "M. Qureshi", 30, "medium"],
  ["Anand Foods Pvt Ltd", "V. Anand", 60, "high"],
  ["Precision Tooling Co", "N. Bhatt", 30, "low"],
  ["Sahyadri Agro Traders", "G. Patil", 45, "medium"],
  ["Orbit Interiors", "D. Menon", 30, "medium"],
  ["Ridgeline Constructions", "H. Sharma", 60, "high"],
  ["Vertex Instruments", "T. Krishnan", 30, "low"],
];

const EXPENSES: Array<[string, number, string, string, number]> = [
  ["Staff salaries", 385000, "monthly", "Payroll", 3],
  ["Factory rent", 95000, "monthly", "Facilities", 1],
  ["Raw material — steel", 240000, "monthly", "Materials", 7],
  ["Electricity & utilities", 48000, "monthly", "Utilities", 10],
  ["GST payment", 132000, "monthly", "Statutory", 18],
  ["Machinery loan EMI", 76000, "monthly", "Debt service", 5],
  ["Transport & freight", 54000, "monthly", "Logistics", 12],
  ["Insurance premium", 88000, "quarterly", "Insurance", 24],
  ["Accounting & compliance", 18000, "monthly", "Professional", 15],
  ["Plant maintenance", 145000, "one_time", "Maintenance", 33],
];

/** Realistic, internally consistent sample MSME data (illustrative only). */
export function buildDemoRows(dataset: DatasetKey, today = new Date()): ImportRow[] {
  const base = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate()));

  if (dataset === "customers") {
    return CUSTOMERS.map(([name, contact, terms, tier]) => ({
      name,
      contact_name: contact,
      email: `${name.split(" ")[0]!.toLowerCase()}@example.in`,
      phone: `+91 98${String(10000000 + Math.abs(hash(name)) % 89999999).slice(0, 8)}`,
      payment_terms_days: String(terms),
      risk_tier: tier,
    }));
  }

  if (dataset === "invoices") {
    const rows: ImportRow[] = [];
    for (let i = 0; i < 40; i++) {
      const c = CUSTOMERS[i % CUSTOMERS.length]!;
      const terms = c[2];
      const issueOffset = -110 + i * 3;
      const amount = 42000 + ((i * 37) % 19) * 11500;
      const dueOffset = issueOffset + terms;
      const slip = c[3] === "high" ? 22 : c[3] === "medium" ? 9 : 2;
      const paid = dueOffset < -5 && i % 5 !== 0;
      rows.push({
        customer: c[0],
        invoice_number: `INV-2026-${String(1001 + i)}`,
        amount: String(amount),
        issue_date: iso(base, issueOffset),
        due_date: iso(base, dueOffset),
        expected_payment_date: iso(base, dueOffset + slip),
        status: paid ? "paid" : dueOffset < 0 ? "overdue" : "outstanding",
        description: i % 3 === 0 ? "Component supply" : i % 3 === 1 ? "Fabrication job" : "Spares & service",
      });
    }
    return rows;
  }

  if (dataset === "receivables") {
    const invoices = buildDemoRows("invoices", today).filter((r) => r["status"] !== "paid");
    return invoices.map((inv) => ({
      customer: inv["customer"] ?? "",
      invoice_number: inv["invoice_number"] ?? "",
      amount: inv["amount"] ?? "",
      expected_date: inv["expected_payment_date"] ?? inv["due_date"] ?? "",
      status: "pending",
      notes: inv["status"] === "overdue" ? "Past due — follow up" : "",
    }));
  }

  if (dataset === "expenses") {
    return EXPENSES.map(([name, amount, frequency, category, day]) => ({
      name,
      amount: String(amount),
      frequency,
      category,
      next_due_date: iso(base, day),
      is_active: frequency === "one_time" ? "false" : "true",
    }));
  }

  const invoices = buildDemoRows("invoices", today).filter((r) => r["status"] === "paid");
  return invoices.map((inv, i) => {
    const expected = inv["expected_payment_date"] ?? "";
    const drift = [(i % 7) - 2, (i % 11) + 1, i % 4][i % 3] ?? 0;
    const actual = iso(new Date(`${expected}T00:00:00Z`), drift);
    return {
      customer: inv["customer"] ?? "",
      invoice_number: inv["invoice_number"] ?? "",
      amount: inv["amount"] ?? "",
      expected_date: expected,
      payment_date: actual,
      direction: "in",
      description: "Invoice settlement",
    };
  });
}

function hash(s: string): number {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  return h;
}
