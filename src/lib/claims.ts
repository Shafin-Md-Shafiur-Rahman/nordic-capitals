// Expense claim receipts live in the private expense-receipts bucket.
// Players upload to claims/<their user id>/, admins add payment receipts to payments/.

export const EXPENSE_RECEIPTS_BUCKET = "expense-receipts";
export const MAX_RECEIPT_BYTES = 5 * 1024 * 1024;

const receiptTypes: Record<string, string> = {
  "application/pdf": "pdf",
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
};

/** File extension for an allowed receipt type, or null. */
export function receiptExtension(type: string) {
  return receiptTypes[type] ?? null;
}

export const claimStatusLabels = {
  pending: "Waiting",
  paid: "Paid",
  rejected: "Rejected",
} as const;
