ALTER TABLE public.businesses
  ADD COLUMN IF NOT EXISTS opening_cash numeric,
  ADD COLUMN IF NOT EXISTS opening_cash_date date;