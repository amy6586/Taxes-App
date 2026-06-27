export const EXPENSE_CATEGORIES = [
  { value: "revenue", label: "Revenue / Income" },
  { value: "software", label: "Software & Subscriptions" },
  { value: "ai_subscriptions", label: "AI Subscriptions" },
  { value: "office_supplies", label: "Office Supplies" },
  { value: "computer_equipment", label: "Computer & Equipment" },
  { value: "travel", label: "Travel" },
  { value: "hotels", label: "Hotels & Accommodation" },
  { value: "meals", label: "Meals & Entertainment" },
  { value: "transportation", label: "Transportation" },
  { value: "education", label: "Education & Training" },
  { value: "books", label: "Books & Media" },
  { value: "professional_services", label: "Professional Services" },
  { value: "insurance", label: "Insurance" },
  { value: "phone", label: "Phone & Mobile" },
  { value: "internet", label: "Internet & Connectivity" },
  { value: "bank_fees", label: "Bank Fees" },
  { value: "marketing", label: "Marketing & Advertising" },
  { value: "office_rent", label: "Office Rent" },
  { value: "coworking", label: "Coworking Space" },
  { value: "utilities", label: "Utilities" },
  { value: "other", label: "Other" },
] as const;

export const DOCUMENT_TYPES = [
  { value: "income_invoice", label: "Income Invoice" },
  { value: "expense_receipt", label: "Expense Receipt" },
  { value: "bank_statement", label: "Bank Statement" },
  { value: "credit_card_statement", label: "Credit Card Statement" },
  { value: "paypal_statement", label: "PayPal Statement" },
  { value: "contract", label: "Contract" },
  { value: "unknown", label: "Unknown" },
] as const;

export const DOCUMENT_STATUSES = [
  { value: "pending", label: "Pending", color: "gray" },
  { value: "extracting", label: "Extracting", color: "blue" },
  { value: "review", label: "Needs Review", color: "yellow" },
  { value: "approved", label: "Approved", color: "green" },
  { value: "rejected", label: "Rejected", color: "red" },
] as const;

export const PAYMENT_METHODS = [
  { value: "bank_transfer", label: "Bank Transfer" },
  { value: "credit_card", label: "Credit Card" },
  { value: "paypal", label: "PayPal" },
  { value: "stripe", label: "Stripe" },
  { value: "wise", label: "Wise" },
  { value: "cash", label: "Cash" },
  { value: "unknown", label: "Unknown" },
] as const;

export const PAYMENT_STATUSES = [
  { value: "paid", label: "Paid" },
  { value: "unpaid", label: "Unpaid" },
  { value: "partial", label: "Partial" },
  { value: "unknown", label: "Unknown" },
] as const;

export const TAX_YEAR = 2025;

// German Kleinunternehmer VAT threshold 2025
export const KLEINUNTERNEHMER_THRESHOLD = 25000;
