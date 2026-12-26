"""Shared domain defaults matching the PAYNEST technical specification."""

DEFAULT_EXPENSE_CATEGORIES = [
    {"name": "Food & Groceries", "icon": "utensils", "color": "#22a06b", "order": 1},
    {"name": "Shopping", "icon": "shopping-bag", "color": "#2563eb", "order": 2},
    {"name": "Transport", "icon": "car", "color": "#0284c7", "order": 3},
    {"name": "Bills & Utilities", "icon": "zap", "color": "#d97706", "order": 4},
    {"name": "Medical", "icon": "heart-pulse", "color": "#d9534f", "order": 5},
    {"name": "Entertainment", "icon": "film", "color": "#d65f8d", "order": 6},
    {"name": "Education", "icon": "graduation-cap", "color": "#6366f1", "order": 7},
    {"name": "Stationery", "icon": "pen-tool", "color": "#64748b", "order": 8},
    {"name": "Other", "icon": "tag", "color": "#475569", "order": 9},
]

DEFAULT_INCOME_CATEGORIES = [
    "Freelance",
    "Part-Time Work",
    "Gifts",
    "Refunds",
    "Other Income",
]

DEFAULT_LOAN_CATEGORIES = [
    "Bike Loan",
    "Personal Loan",
    "Home Loan",
    "Education Loan",
    "TV Loan",
    "AC Loan",
    "Appliance Loan",
    "Other Loans",
]

CALENDAR_EVENT_CATEGORIES = [
    "Bill Payments",
    "EMI Payments",
    "Salary Dates",
    "Personal Reminders",
    "Other Financial Events",
]

PAYMENT_METHODS = ["Cash", "UPI", "Bank Transfer", "Debit Card", "Credit Card", "Other"]

DEFAULT_SIDEBAR_ITEMS = [
    "dashboard",
    "salary",
    "income",
    "expenses",
    "transactions",
    "loans",
    "calendar",
    "analytics",
    "savings",
    "tracking",
    "settings",
]

DEFAULT_DASHBOARD_CARDS = [
    "total_income",
    "total_expenses",
    "remaining_balance",
    "total_spent",
    "actual_savings",
    "monthly_target",
]

# Rule-based saving suggestions (deterministic, zero AI/ML)
SAVING_SUGGESTION_RULES = {
    "Food & Groceries": "Suggest reviewing frequent purchases and planning weekly groceries.",
    "Shopping": "Suggest setting a monthly shopping limit before discretionary purchases.",
    "Entertainment": "Suggest creating a separate entertainment budget for the month.",
    "Transport": "Suggest reviewing regular travel costs and exploring pass or pooling options.",
    "Bills & Utilities": "Suggest checking peak utility usage and recurring service plans.",
    "Subscriptions": "Suggest reviewing unused subscriptions and cancelling idle plans.",
    "Medical": "Suggest maintaining a dedicated medical reserve for recurring health costs.",
    "Education": "Suggest planning education costs ahead with a dedicated saving goal.",
    "Stationery": "Suggest bundling stationery purchases monthly to reduce ad-hoc spend.",
}

DEFAULT_SUGGESTION_ACTION = (
    "Suggest reviewing recent transactions in this category and setting a monthly cap."
)
