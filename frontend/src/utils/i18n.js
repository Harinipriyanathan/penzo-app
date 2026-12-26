/* i18n foundation ready for English (default) and Tamil support (spec Section 16.8) */
export const TRANSLATIONS = {
  en: {
    appName: 'PENZO',
    dashboard: 'Dashboard',
    salary: 'Salary Details',
    income: 'Income',
    expenses: 'Expenses',
    transactions: 'Transactions',
    loans: 'Loans & EMI',
    calendar: 'Calendar & Reminders',
    analytics: 'Analytics & Reports',
    savings: 'Saving Goals',
    tracking: 'Tracking',
    settings: 'Settings',
  },
  ta: {
    appName: 'PENZO',
    dashboard: 'முகப்பு',
    salary: 'சம்பள விவரங்கள்',
    income: 'வருமானம்',
    expenses: 'செலவுகள்',
    transactions: 'பரிவர்த்தனைகள்',
    loans: 'கடன்கள் & EMI',
    calendar: 'நாட்காட்டி & நினைவூட்டல்கள்',
    analytics: 'பகுப்பாய்வு & அறிக்கைகள்',
    savings: 'சேமிப்பு இலக்குகள்',
    tracking: 'கண்காணிப்பு',
    settings: 'அமைப்புகள்',
  },
};

export function t(key, lang = 'en') {
  return TRANSLATIONS[lang]?.[key] || TRANSLATIONS.en[key] || key;
}
