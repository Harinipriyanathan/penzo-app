# PAYNEST – Accounting & Financial Calculation Rules

All monetary values are stored in MySQL as `DECIMAL(15, 2)` and processed in Python using `decimal.Decimal` (never `FLOAT` or `DOUBLE`). All values are displayed consistently in Indian Rupees (`INR` / `₹`).

## Core Formulas (Centralized in Backend `financial_calculator.py`)

| Metric | Formula |
|---|---|
| **Salary Total Earnings** | `Basic Salary + HRA + Travel + Medical + Special Allowance + Bonus + Other Earnings` |
| **Salary Total Deductions** | `Tax + PF + Professional Tax + Insurance + Other Deductions` |
| **Net Salary** | `Total Earnings - Total Deductions` |
| **Total Income** | `Sum(Net Salary) + Sum(Additional Income)` |
| **Total Expenses** | `Sum(Eligible Expense Transactions)` (includes EMI/transfers only if explicitly linked/converted without duplication) |
| **Remaining Balance** | `Total Income - Total Expenses` |
| **Actual Savings** | `Total Income - Total Expenses` |
| **Savings Percentage** | `(Actual Savings / Total Income) * 100` (0 when Total Income is 0) |
| **Loan Outstanding Balance** | `Original Loan Amount - Sum(Recorded Principal Repaid / Payments)` (consistent per loan accounting model) |
| **Month-over-Month Change** | `Difference = Current - Previous`; `% Change = (Difference / abs(Previous)) * 100` |

## The 10 Non-Negotiable Accounting Rules

1. **No Salary Double-Counting**: Salary records live in `salary_records` / `salary_components` and are never duplicated inside `income_records`.
2. **Personal Transfers ≠ Expenses**: Records in `transactions` (`sent` / `received`) are tracked independently and do not automatically become expenses. An optional user-confirmed action can convert a `sent` transaction to an `expense_transaction` with a unique `linked_transaction_id` to prevent duplicate counting.
3. **Account Transfers ≠ Income**: Money received in `transactions` does not automatically become income.
4. **No Loan Principal Double-Counting**: `emi_payments` are linked to `loans`. If an EMI is optionally recorded as an expense, `linked_emi_payment_id` prevents double counting in loan repayment summaries vs expenses.
5. **Targets ≠ Actual Savings**: `monthly_tracking_targets.desired_savings` represents planned targets only and is never added to actual savings.
6. **Manual Savings Contributions ≠ Additional Income/Actual Savings**: `savings_entries` track contributions toward specific `saving_goals` separately from `Actual Savings = Total Income - Total Expenses`.
7. **Completed Status Only**: `pending` or `failed` personal transactions are excluded from completed payment totals.
8. **Strict Date Ranges**: All monthly/period calculations use inclusive start and end calendar dates (`[start_date, end_date]`).
9. **Decimal Arithmetic**: All financial storage and backend calculations use `DECIMAL(15, 2)` and `decimal.Decimal` rounded with `ROUND_HALF_UP`.
10. **INR Consistency**: Default currency is `INR` (`₹`) with Indian numbering format (`₹1,25,000.00`).
