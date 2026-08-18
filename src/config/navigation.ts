import {
  LayoutDashboard,
  Database,
  LineChart,
  ShieldAlert,
  FlaskConical,
  Scale,
  MessageSquareText,
  Settings,
  type LucideIcon,
} from "lucide-react";

export type NavItem = {
  label: string;
  to: string;
  icon: LucideIcon;
  description: string;
};

export type NavGroup = {
  title: string;
  items: NavItem[];
};

export const navGroups: NavGroup[] = [
  {
    title: "Overview",
    items: [
      {
        label: "Dashboard",
        to: "/dashboard",
        icon: LayoutDashboard,
        description: "Cash position, risk signals and resilience at a glance",
      },
      {
        label: "Financial Data",
        to: "/financial-data",
        icon: Database,
        description: "Import, review and correct invoices, receivables and expenses",
      },
    ],
  },
  {
    title: "Digital Twin",
    items: [
      {
        label: "Forecast",
        to: "/forecast",
        icon: LineChart,
        description: "60–90 day projected cash position and liquidity gaps",
      },
      {
        label: "Risk",
        to: "/risk",
        icon: ShieldAlert,
        description: "Concentration, delayed-payment and liquidity risk",
      },
      {
        label: "Stress Lab",
        to: "/stress-lab",
        icon: FlaskConical,
        description: "Simulate payment delays, revenue and expense shocks",
      },
    ],
  },
  {
    title: "Decisions",
    items: [
      {
        label: "Decisions",
        to: "/options",
        icon: Scale,
        description: "Compare non-debt, invoice finance and working-capital planning options",
      },
      {
        label: "Ask CashTwin",
        to: "/ask",
        icon: MessageSquareText,
        description: "Ask questions about your cash position in plain language",
      },
      {
        label: "Settings",
        to: "/settings",
        icon: Settings,
        description: "Business profile, consent and preferences",
      },
    ],
  },
];

export const navItems: NavItem[] = navGroups.flatMap((g) => g.items);
