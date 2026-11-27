import { NextRequest, NextResponse } from "next/server";
import { extractInvoiceWithAI } from "@/lib/ai/extractor";
import { validateInvoiceData } from "@/lib/validation/invoiceValidator";
import { matchPurchaseOrder } from "@/lib/matching/poMatcher";

export async function POST(req: NextRequest) {
  try {
    const formData = await req.formData();
    const file = formData.get("file") as File | null;
    const templateType = formData.get("templateType") as string | null;
    const manualText = formData.get("rawText") as string | null;

    let fileName = file?.name || "invoice.pdf";
    let extractedText = manualText || "";

    // If a demo template was selected
    if (templateType === "discrepancy_demo" || templateType === "po-2024-001") {
      fileName = "TechLogix_INV-8821_Discrepancy.pdf";
      extractedText = `TECHLOGIX INFRASTRUCTURE INC.
Invoice #: INV-8821
Purchase Order #: PO-2024-001
Date: November 15, 2024
Due Date: December 15, 2024
Tax ID: 94-2849102
Billing Email: billing@techlogix.io

Bill To:
FinPilot AI Accounts Payable

Line Items:
Item: Dedicated High-Memory Cloud Nodes (Cluster A)
Qty: 5
Unit Price: $1,100.00
Amount: $5,500.00

Subtotal: $5,500.00
Tax: $0.00
Total Amount Due: $5,500.00
Payment Terms: Net 30`;
    } else if (templateType === "apex_standard") {
      fileName = "Apex_Office_INV-1044.pdf";
      extractedText = `APEX OFFICE SUPPLIES
Invoice #: INV-1044
Purchase Order #: PO-2024-002
Date: November 10, 2024
Due Date: November 25, 2024
Tax ID: 13-8947211

Line Items:
10x Ergonomic Lumbar Mesh Office Chairs @ $85.00 = $850.00
Subtotal: $850.00
Tax: $0.00
Total: $850.00`;
    } else if (file) {
      // Basic text extraction from file or simulated OCR reading
      const buffer = await file.arrayBuffer();
      const stringData = Buffer.from(buffer).toString("utf-8");
      // If binary or PDF, extract printable strings or use file metadata
      const printable = stringData.replace(/[^\x20-\x7E\n\r]/g, " ").trim();
      extractedText = printable.length > 50 ? printable : `Extracted text from uploaded document: ${file.name}. Invoice from Vendor with items and total.`;
    }

    // Step 1: Run AI Extraction
    const extractedData = await extractInvoiceWithAI(extractedText, fileName);

    // Step 2: Run Deterministic Validation Checks
    const validationResult = await validateInvoiceData({
      invoiceNumber: extractedData.invoiceNumber,
      vendorName: extractedData.vendorName,
      invoiceDate: extractedData.invoiceDate,
      dueDate: extractedData.dueDate,
      items: extractedData.items,
      subtotal: extractedData.subtotal,
      taxAmount: extractedData.taxAmount,
      totalAmount: extractedData.totalAmount,
    });

    // Step 3: Run Purchase Order Matching
    const poMatchResult = await matchPurchaseOrder({
      poNumber: extractedData.poNumber,
      vendorName: extractedData.vendorName,
      invoiceAmount: extractedData.totalAmount,
      invoiceItems: extractedData.items,
    });

    // If PO discrepancy exists, add a warning to validation
    if (poMatchResult.status === "over_po") {
      validationResult.warnings.push(
        poMatchResult.discrepancyReason ||
          `Invoice exceeds Purchase Order by $${poMatchResult.difference.toFixed(2)}.`
      );
    }

    // Determine required approval tier
    let requiredRole = "manager";
    if (poMatchResult.status === "over_po" || poMatchResult.difference > 0) {
      requiredRole = "senior_approver"; // Discrepancies escalate to senior
    } else if (extractedData.totalAmount <= 1000) {
      requiredRole = "manager";
    } else if (extractedData.totalAmount <= 5000) {
      requiredRole = "finance";
    } else {
      requiredRole = "senior_approver";
    }

    return NextResponse.json({
      success: true,
      extractedData,
      validationResult,
      poMatchResult,
      requiredRole,
      fileName,
      extractedText,
    });
  } catch (error: any) {
    return NextResponse.json(
      { error: error.message || "Failed to extract invoice" },
      { status: 500 }
    );
  }
}
