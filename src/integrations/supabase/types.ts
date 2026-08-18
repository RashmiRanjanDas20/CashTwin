export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.15"
  }
  public: {
    Tables: {
      business_members: {
        Row: {
          business_id: string
          created_at: string
          id: string
          role: Database["public"]["Enums"]["app_role"]
          updated_at: string
          user_id: string
        }
        Insert: {
          business_id: string
          created_at?: string
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          updated_at?: string
          user_id: string
        }
        Update: {
          business_id?: string
          created_at?: string
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "business_members_business_id_fkey"
            columns: ["business_id"]
            isOneToOne: false
            referencedRelation: "businesses"
            referencedColumns: ["id"]
          },
        ]
      }
      businesses: {
        Row: {
          address: Json | null
          created_at: string
          currency: string
          forecast_horizon_days: number
          founded_date: string | null
          gstin: string | null
          id: string
          industry: string | null
          is_demo: boolean
          legal_name: string | null
          name: string
          opening_cash: number | null
          opening_cash_date: string | null
          owner_id: string
          safe_cash_threshold: number | null
          updated_at: string
        }
        Insert: {
          address?: Json | null
          created_at?: string
          currency?: string
          forecast_horizon_days?: number
          founded_date?: string | null
          gstin?: string | null
          id?: string
          industry?: string | null
          is_demo?: boolean
          legal_name?: string | null
          name: string
          opening_cash?: number | null
          opening_cash_date?: string | null
          owner_id: string
          safe_cash_threshold?: number | null
          updated_at?: string
        }
        Update: {
          address?: Json | null
          created_at?: string
          currency?: string
          forecast_horizon_days?: number
          founded_date?: string | null
          gstin?: string | null
          id?: string
          industry?: string | null
          is_demo?: boolean
          legal_name?: string | null
          name?: string
          opening_cash?: number | null
          opening_cash_date?: string | null
          owner_id?: string
          safe_cash_threshold?: number | null
          updated_at?: string
        }
        Relationships: []
      }
      customers: {
        Row: {
          business_id: string
          contact_name: string | null
          created_at: string
          email: string | null
          id: string
          import_batch_id: string | null
          metadata: Json | null
          name: string
          payment_terms_days: number
          phone: string | null
          risk_tier: string | null
          updated_at: string
        }
        Insert: {
          business_id: string
          contact_name?: string | null
          created_at?: string
          email?: string | null
          id?: string
          import_batch_id?: string | null
          metadata?: Json | null
          name: string
          payment_terms_days?: number
          phone?: string | null
          risk_tier?: string | null
          updated_at?: string
        }
        Update: {
          business_id?: string
          contact_name?: string | null
          created_at?: string
          email?: string | null
          id?: string
          import_batch_id?: string | null
          metadata?: Json | null
          name?: string
          payment_terms_days?: number
          phone?: string | null
          risk_tier?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "customers_business_id_fkey"
            columns: ["business_id"]
            isOneToOne: false
            referencedRelation: "businesses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "customers_import_batch_id_fkey"
            columns: ["import_batch_id"]
            isOneToOne: false
            referencedRelation: "import_batches"
            referencedColumns: ["id"]
          },
        ]
      }
      expenses: {
        Row: {
          amount: number
          business_id: string
          category: string | null
          created_at: string
          frequency: string
          id: string
          import_batch_id: string | null
          is_active: boolean
          metadata: Json | null
          name: string
          next_due_date: string | null
          updated_at: string
        }
        Insert: {
          amount?: number
          business_id: string
          category?: string | null
          created_at?: string
          frequency?: string
          id?: string
          import_batch_id?: string | null
          is_active?: boolean
          metadata?: Json | null
          name: string
          next_due_date?: string | null
          updated_at?: string
        }
        Update: {
          amount?: number
          business_id?: string
          category?: string | null
          created_at?: string
          frequency?: string
          id?: string
          import_batch_id?: string | null
          is_active?: boolean
          metadata?: Json | null
          name?: string
          next_due_date?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "expenses_business_id_fkey"
            columns: ["business_id"]
            isOneToOne: false
            referencedRelation: "businesses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "expenses_import_batch_id_fkey"
            columns: ["import_batch_id"]
            isOneToOne: false
            referencedRelation: "import_batches"
            referencedColumns: ["id"]
          },
        ]
      }
      financial_options: {
        Row: {
          assumptions: string | null
          business_id: string
          created_at: string
          description: string | null
          estimated_cost_percent: number | null
          gap_reduction: number | null
          id: string
          is_recommended: boolean
          liquidity_improvement: number | null
          metadata: Json | null
          name: string
          option_type: string
          trade_offs: string | null
          updated_at: string
        }
        Insert: {
          assumptions?: string | null
          business_id: string
          created_at?: string
          description?: string | null
          estimated_cost_percent?: number | null
          gap_reduction?: number | null
          id?: string
          is_recommended?: boolean
          liquidity_improvement?: number | null
          metadata?: Json | null
          name: string
          option_type: string
          trade_offs?: string | null
          updated_at?: string
        }
        Update: {
          assumptions?: string | null
          business_id?: string
          created_at?: string
          description?: string | null
          estimated_cost_percent?: number | null
          gap_reduction?: number | null
          id?: string
          is_recommended?: boolean
          liquidity_improvement?: number | null
          metadata?: Json | null
          name?: string
          option_type?: string
          trade_offs?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "financial_options_business_id_fkey"
            columns: ["business_id"]
            isOneToOne: false
            referencedRelation: "businesses"
            referencedColumns: ["id"]
          },
        ]
      }
      import_batches: {
        Row: {
          business_id: string
          counts: Json
          created_at: string
          created_by: string | null
          id: string
          source_name: string
          updated_at: string
        }
        Insert: {
          business_id: string
          counts?: Json
          created_at?: string
          created_by?: string | null
          id?: string
          source_name: string
          updated_at?: string
        }
        Update: {
          business_id?: string
          counts?: Json
          created_at?: string
          created_by?: string | null
          id?: string
          source_name?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "import_batches_business_id_fkey"
            columns: ["business_id"]
            isOneToOne: false
            referencedRelation: "businesses"
            referencedColumns: ["id"]
          },
        ]
      }
      invoices: {
        Row: {
          amount: number
          business_id: string
          created_at: string
          customer_id: string | null
          description: string | null
          due_date: string
          id: string
          import_batch_id: string | null
          invoice_number: string
          issue_date: string
          metadata: Json | null
          paid_date: string | null
          status: string
          updated_at: string
        }
        Insert: {
          amount?: number
          business_id: string
          created_at?: string
          customer_id?: string | null
          description?: string | null
          due_date: string
          id?: string
          import_batch_id?: string | null
          invoice_number: string
          issue_date: string
          metadata?: Json | null
          paid_date?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          amount?: number
          business_id?: string
          created_at?: string
          customer_id?: string | null
          description?: string | null
          due_date?: string
          id?: string
          import_batch_id?: string | null
          invoice_number?: string
          issue_date?: string
          metadata?: Json | null
          paid_date?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "invoices_business_id_fkey"
            columns: ["business_id"]
            isOneToOne: false
            referencedRelation: "businesses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invoices_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invoices_import_batch_id_fkey"
            columns: ["import_batch_id"]
            isOneToOne: false
            referencedRelation: "import_batches"
            referencedColumns: ["id"]
          },
        ]
      }
      payment_history: {
        Row: {
          amount: number
          business_id: string
          category: string | null
          created_at: string
          customer_id: string | null
          description: string | null
          direction: string
          id: string
          import_batch_id: string | null
          invoice_id: string | null
          metadata: Json | null
          payment_date: string
          updated_at: string
        }
        Insert: {
          amount?: number
          business_id: string
          category?: string | null
          created_at?: string
          customer_id?: string | null
          description?: string | null
          direction?: string
          id?: string
          import_batch_id?: string | null
          invoice_id?: string | null
          metadata?: Json | null
          payment_date: string
          updated_at?: string
        }
        Update: {
          amount?: number
          business_id?: string
          category?: string | null
          created_at?: string
          customer_id?: string | null
          description?: string | null
          direction?: string
          id?: string
          import_batch_id?: string | null
          invoice_id?: string | null
          metadata?: Json | null
          payment_date?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "payment_history_business_id_fkey"
            columns: ["business_id"]
            isOneToOne: false
            referencedRelation: "businesses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payment_history_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payment_history_import_batch_id_fkey"
            columns: ["import_batch_id"]
            isOneToOne: false
            referencedRelation: "import_batches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payment_history_invoice_id_fkey"
            columns: ["invoice_id"]
            isOneToOne: false
            referencedRelation: "invoices"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          avatar_url: string | null
          created_at: string
          full_name: string | null
          id: string
          updated_at: string
        }
        Insert: {
          avatar_url?: string | null
          created_at?: string
          full_name?: string | null
          id: string
          updated_at?: string
        }
        Update: {
          avatar_url?: string | null
          created_at?: string
          full_name?: string | null
          id?: string
          updated_at?: string
        }
        Relationships: []
      }
      receivables: {
        Row: {
          amount: number
          business_id: string
          created_at: string
          customer_id: string | null
          expected_date: string | null
          id: string
          import_batch_id: string | null
          invoice_id: string | null
          notes: string | null
          status: string
          updated_at: string
        }
        Insert: {
          amount?: number
          business_id: string
          created_at?: string
          customer_id?: string | null
          expected_date?: string | null
          id?: string
          import_batch_id?: string | null
          invoice_id?: string | null
          notes?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          amount?: number
          business_id?: string
          created_at?: string
          customer_id?: string | null
          expected_date?: string | null
          id?: string
          import_batch_id?: string | null
          invoice_id?: string | null
          notes?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "receivables_business_id_fkey"
            columns: ["business_id"]
            isOneToOne: false
            referencedRelation: "businesses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "receivables_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "receivables_import_batch_id_fkey"
            columns: ["import_batch_id"]
            isOneToOne: false
            referencedRelation: "import_batches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "receivables_invoice_id_fkey"
            columns: ["invoice_id"]
            isOneToOne: false
            referencedRelation: "invoices"
            referencedColumns: ["id"]
          },
        ]
      }
      scenario_results: {
        Row: {
          business_id: string
          created_at: string
          generated_at: string
          id: string
          result_json: Json
          scenario_id: string
          updated_at: string
        }
        Insert: {
          business_id: string
          created_at?: string
          generated_at?: string
          id?: string
          result_json?: Json
          scenario_id: string
          updated_at?: string
        }
        Update: {
          business_id?: string
          created_at?: string
          generated_at?: string
          id?: string
          result_json?: Json
          scenario_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "scenario_results_business_id_fkey"
            columns: ["business_id"]
            isOneToOne: false
            referencedRelation: "businesses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "scenario_results_scenario_id_fkey"
            columns: ["scenario_id"]
            isOneToOne: false
            referencedRelation: "scenarios"
            referencedColumns: ["id"]
          },
        ]
      }
      scenarios: {
        Row: {
          business_id: string
          created_at: string
          expense_shock_percent: number
          id: string
          is_baseline: boolean
          metadata: Json | null
          name: string
          payment_delay_days: number
          revenue_shock_percent: number
          updated_at: string
        }
        Insert: {
          business_id: string
          created_at?: string
          expense_shock_percent?: number
          id?: string
          is_baseline?: boolean
          metadata?: Json | null
          name: string
          payment_delay_days?: number
          revenue_shock_percent?: number
          updated_at?: string
        }
        Update: {
          business_id?: string
          created_at?: string
          expense_shock_percent?: number
          id?: string
          is_baseline?: boolean
          metadata?: Json | null
          name?: string
          payment_delay_days?: number
          revenue_shock_percent?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "scenarios_business_id_fkey"
            columns: ["business_id"]
            isOneToOne: false
            referencedRelation: "businesses"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      has_business_role: {
        Args: {
          _business_id: string
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      is_business_member: {
        Args: { _business_id: string; _user_id: string }
        Returns: boolean
      }
    }
    Enums: {
      app_role: "admin" | "member" | "viewer"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      app_role: ["admin", "member", "viewer"],
    },
  },
} as const
