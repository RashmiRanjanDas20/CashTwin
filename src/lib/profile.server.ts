import type { SupabaseClient } from "@supabase/supabase-js";

type Client = SupabaseClient<any, any, any>;

export const SUPPORTED_CURRENCIES = ["INR"] as const;
export const SUPPORTED_HORIZONS = [30, 60, 90] as const;

export type BusinessProfile = {
  id: string;
  name: string;
  currency: string;
  forecastHorizonDays: number;
};

async function assertMember(supabase: Client, userId: string, businessId: string) {
  const { data } = await supabase
    .from("business_members")
    .select("business_id")
    .eq("business_id", businessId)
    .eq("user_id", userId)
    .maybeSingle();
  if (!data) throw new Error("You do not have access to this business.");
}

export async function readBusinessProfile(
  supabase: Client,
  userId: string,
  businessId: string,
): Promise<BusinessProfile> {
  await assertMember(supabase, userId, businessId);
  const { data } = await supabase
    .from("businesses")
    .select("id, name, currency, forecast_horizon_days")
    .eq("id", businessId)
    .maybeSingle();
  if (!data) throw new Error("This business workspace could not be read.");
  return {
    id: data.id as string,
    name: (data.name as string) ?? "My Business",
    currency: (data.currency as string) ?? "INR",
    forecastHorizonDays: Number((data as any).forecast_horizon_days ?? 90),
  };
}

export async function writeBusinessProfile(
  supabase: Client,
  userId: string,
  businessId: string,
  values: { name: string; currency: string; forecastHorizonDays: number },
): Promise<BusinessProfile> {
  await assertMember(supabase, userId, businessId);
  const { error } = await supabase
    .from("businesses")
    .update({
      name: values.name,
      currency: values.currency,
      forecast_horizon_days: values.forecastHorizonDays,
    })
    .eq("id", businessId);
  if (error) throw new Error("Could not save your business profile.");
  return readBusinessProfile(supabase, userId, businessId);
}
