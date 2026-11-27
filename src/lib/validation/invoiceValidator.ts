import mongoose from "mongoose";
import { ILineItem, IValidationResult } from "@/types";
import { Invoice } from "@/lib/models/Invoice";
import { mockStore } from "@/lib/db/mockStore";

interface ValidateInvoiceParams {
  invoiceNumber: string;
  vendorName: string;
  invoiceDate: string | Date;
  dueDate: string | Date;
  items: ILineItem[];
  subtotal: number;
  taxAmount: number;
  totalAmount: number;
  existingInvoiceId?: string;
}

export async function validateInvoiceData({
  invoiceNumber,
  vendorName,
  invoiceDate,
  dueDate,
  items,
  subtotal,
  taxAmount,
  totalAmount,
  existingInvoiceId,
}: ValidateInvoiceParams): Promise<IValidationResult> {
  const errors: string[] = [];
  const warnings: string[] = [];

  const checks = {
    missingFields: false,
    invalidDates: false,
    mathMismatch: false,
    taxMismatch: false,
    duplicateInvoiceNumber: false,
    vendorMismatch: false,
  };

  // 1. Missing fields check
  if (!invoiceNumber || invoiceNumber.trim() === "") {
    errors.push("Invoice number is missing.");
    checks.missingFields = true;
  }
  if (!vendorName || vendorName.trim() === "") {
    errors.push("Vendor name is missing.");
    checks.missingFields = true;
  }
  if (!items || items.length === 0) {
    errors.push("Invoice must contain at least one line item.");
    checks.missingFields = true;
  }

  // 2. Date validity check
  const invDateObj = new Date(invoiceDate);
  const dueDateObj = new Date(dueDate);

  if (isNaN(invDateObj.getTime())) {
    errors.push("Invoice date is invalid.");
    checks.invalidDates = true;
  }
  if (isNaN(dueDateObj.getTime())) {
    errors.push("Due date is invalid.");
    checks.invalidDates = true;
  }

  if (!isNaN(invDateObj.getTime()) && !isNaN(dueDateObj.getTime())) {
    if (dueDateObj < invDateObj) {
      warnings.push("Due date is earlier than the invoice issuance date.");
      checks.invalidDates = true;
    }
    const now = new Date();
    if (dueDateObj < now) {
      warnings.push(`Invoice is past due (Due Date: ${dueDateObj.toISOString().split("T")[0]}).`);
    }
  }

  // 3. Mathematical check: Line items summation vs subtotal
  let calculatedSubtotal = 0;
  for (const item of items || []) {
    const itemTotal = Number((item.quantity * item.unitPrice).toFixed(2));
    const statedAmount = Number((item.amount || 0).toFixed(2));
    if (Math.abs(itemTotal - statedAmount) > 0.05) {
      warnings.push(
        `Line item "${item.description}": calculated ${item.quantity} × $${item.unitPrice} = $${itemTotal}, but stated is $${statedAmount}.`
      );
      checks.mathMismatch = true;
    }
    calculatedSubtotal += statedAmount || itemTotal;
  }
  calculatedSubtotal = Number(calculatedSubtotal.toFixed(2));

  if (Math.abs(calculatedSubtotal - subtotal) > 0.1) {
    errors.push(
      `Line items subtotal sum ($${calculatedSubtotal.toFixed(2)}) does not match invoice subtotal ($${subtotal.toFixed(2)}).`
    );
    checks.mathMismatch = true;
  }

  // 4. Mathematical check: Subtotal + Tax = Total
  const expectedTotal = Number((subtotal + (taxAmount || 0)).toFixed(2));
  if (Math.abs(expectedTotal - totalAmount) > 0.1) {
    errors.push(
      `Total amount ($${totalAmount.toFixed(2)}) does not equal Subtotal ($${subtotal.toFixed(2)}) + Tax ($${(taxAmount || 0).toFixed(2)}). Expected: $${expectedTotal.toFixed(2)}.`
    );
    checks.mathMismatch = true;
  }

  // 5. Tax discrepancy check
  if (taxAmount > 0 && subtotal > 0) {
    const effectiveTaxRate = (taxAmount / subtotal) * 100;
    if (effectiveTaxRate > 30) {
      warnings.push(
        `Unusually high tax calculation detected: ${effectiveTaxRate.toFixed(1)}% of subtotal.`
      );
      checks.taxMismatch = true;
    }
  }

  // 6. Duplicate invoice number check for the same vendor
  if (invoiceNumber && vendorName) {
    let duplicate: any = null;

    if (mongoose.connection.readyState === 1) {
      try {
        const duplicateQuery: any = {
          invoiceNumber: { $regex: new RegExp(`^${invoiceNumber.trim()}$`, "i") },
          vendorName: { $regex: new RegExp(`^${vendorName.trim()}$`, "i") },
        };
        if (existingInvoiceId) {
          duplicateQuery._id = { $ne: existingInvoiceId };
        }
        duplicate = await Invoice.findOne(duplicateQuery);
      } catch {}
    }

    if (!duplicate) {
      duplicate = mockStore.invoices.find(
        (i) =>
          i.invoiceNumber.toLowerCase() === invoiceNumber.trim().toLowerCase() &&
          i.vendorName.toLowerCase() === vendorName.trim().toLowerCase() &&
          (!existingInvoiceId || i._id !== existingInvoiceId)
      );
    }

    if (duplicate) {
      errors.push(
        `Duplicate detected: Invoice #${invoiceNumber} for vendor "${vendorName}" already exists in the system (Status: ${duplicate.status.toUpperCase()}).`
      );
      checks.duplicateInvoiceNumber = true;
    }
  }

  return {
    isValid: errors.length === 0,
    errors,
    warnings,
    checks,
  };
}
