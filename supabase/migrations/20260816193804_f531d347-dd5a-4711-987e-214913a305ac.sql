DO $$
DECLARE
  target_business_id uuid;
BEGIN
  SELECT real_business.id
  INTO target_business_id
  FROM public.businesses AS real_business
  WHERE real_business.is_demo = false
    AND EXISTS (
      SELECT 1
      FROM public.businesses AS demo_business
      WHERE demo_business.owner_id = real_business.owner_id
        AND demo_business.is_demo = true
    )
    AND NOT EXISTS (
      SELECT 1
      FROM public.import_batches AS batch
      WHERE batch.business_id = real_business.id
    )
    AND (
      SELECT count(*)
      FROM public.customers AS customer
      WHERE customer.business_id = real_business.id
        AND customer.name IN (
          'Anand Foods Pvt Ltd',
          'Bluewave Logistics',
          'Kaveri Electricals',
          'Meridian Auto Components',
          'Nova Packaging LLP',
          'Orbit Interiors',
          'Precision Tooling Co',
          'Ridgeline Constructions',
          'Sahyadri Agro Traders',
          'Sundar Textiles',
          'Trident Engineering Works',
          'Vertex Instruments'
        )
    ) = 12
    AND (
      SELECT count(*)
      FROM public.customers AS customer
      WHERE customer.business_id = real_business.id
    ) = 12
    AND (
      SELECT count(*)
      FROM public.invoices AS invoice
      WHERE invoice.business_id = real_business.id
        AND invoice.invoice_number BETWEEN 'INV-2026-1001' AND 'INV-2026-1040'
    ) = 40
    AND (
      SELECT count(*)
      FROM public.invoices AS invoice
      WHERE invoice.business_id = real_business.id
    ) = 40
  ORDER BY real_business.created_at
  LIMIT 1;

  IF target_business_id IS NOT NULL THEN
    DELETE FROM public.payment_history WHERE business_id = target_business_id;
    DELETE FROM public.receivables WHERE business_id = target_business_id;
    DELETE FROM public.invoices WHERE business_id = target_business_id;
    DELETE FROM public.expenses WHERE business_id = target_business_id;
    DELETE FROM public.customers WHERE business_id = target_business_id;
  END IF;
END
$$;