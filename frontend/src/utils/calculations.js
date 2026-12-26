/** Client-side display preview helpers only. Authoritative calculations live in the backend. */

export function sumNumbers(values) {
  return values.reduce((acc, v) => acc + (Number(v) || 0), 0);
}

export function previewSalaryTotals(form) {
  const basic = Number(form.basic_salary) || 0;
  const earnings = sumNumbers([
    basic,
    form.hra,
    form.travel_allowance,
    form.medical_allowance,
    form.special_allowance,
    form.bonus,
    form.other_earnings,
  ]);
  const deductions = sumNumbers([
    form.tax,
    form.pf,
    form.professional_tax,
    form.insurance,
    form.other_deductions,
  ]);
  return {
    total_earnings: earnings,
    total_deductions: deductions,
    net_salary: earnings - deductions,
  };
}

export function clampPercent(value) {
  const n = Number(value) || 0;
  if (n < 0) return 0;
  if (n > 100) return 100;
  return n;
}
