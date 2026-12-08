import { IInvoice, IPurchaseOrder, IVendor } from "@/types";
import { formatCurrency, formatDate, getRoleDisplayName } from "@/lib/utils";

function sanitizePdfText(input: unknown): string {
  return String(input ?? "")
    .replace(/[^\x20-\x7E]/g, " ")
    .replace(/\\/g, "\\\\")
    .replace(/\(/g, "\\(")
    .replace(/\)/g, "\\)");
}

function truncateText(text: string, maxLen: number): string {
  if (text.length <= maxLen) return text;
  return `${text.slice(0, Math.max(0, maxLen - 3))}...`;
}

/**
 * Generates a clean, valid PDF 1.4 document for an invoice without external dependencies
 * and triggers a direct `.pdf` download in the browser.
 */
export function downloadInvoicePdf(invoice: IInvoice): void {
  const cmds: string[] = [];

  const drawText = (
    x: number,
    y: number,
    text: string,
    size = 10,
    bold = false,
    rgb: [number, number, number] = [0.06, 0.09, 0.16]
  ) => {
    const font = bold ? "/F2" : "/F1";
    cmds.push(
      `BT ${font} ${size} Tf ${rgb[0]} ${rgb[1]} ${rgb[2]} rg 1 0 0 1 ${x} ${y} Tm (${sanitizePdfText(
        text
      )}) Tj ET`
    );
  };

  const drawRect = (
    x: number,
    y: number,
    w: number,
    h: number,
    fillRgb?: [number, number, number],
    strokeRgb?: [number, number, number]
  ) => {
    if (fillRgb && strokeRgb) {
      cmds.push(
        `${fillRgb[0]} ${fillRgb[1]} ${fillRgb[2]} rg ${strokeRgb[0]} ${strokeRgb[1]} ${strokeRgb[2]} RG 0.8 w ${x} ${y} ${w} ${h} re B`
      );
    } else if (fillRgb) {
      cmds.push(`${fillRgb[0]} ${fillRgb[1]} ${fillRgb[2]} rg ${x} ${y} ${w} ${h} re f`);
    } else if (strokeRgb) {
      cmds.push(`${strokeRgb[0]} ${strokeRgb[1]} ${strokeRgb[2]} RG 0.8 w ${x} ${y} ${w} ${h} re S`);
    }
  };

  const drawLine = (x1: number, y1: number, x2: number, y2: number, rgb: [number, number, number] = [0.89, 0.91, 0.94]) => {
    cmds.push(`${rgb[0]} ${rgb[1]} ${rgb[2]} RG 0.7 w ${x1} ${y1} m ${x2} ${y2} l S`);
  };

  // Top Header Banner (Navy)
  drawRect(0, 712, 612, 80, [0.06, 0.09, 0.16]);
  drawText(40, 756, "FinPilot AI", 18, true, [1, 1, 1]);
  drawText(40, 736, "Autonomous Accounts Payable & Invoice Record", 9, false, [0.64, 0.72, 0.82]);

  const statusLabel = String(invoice.status || "pending").replace(/_/g, " ").toUpperCase();
  drawText(420, 756, `INVOICE #${invoice.invoiceNumber || "N/A"}`, 13, true, [0.2, 0.83, 0.6]);
  drawText(420, 736, `Status: ${statusLabel}`, 9.5, true, [1, 1, 1]);

  // Overview Box
  drawRect(40, 588, 532, 102, [0.98, 0.99, 1], [0.88, 0.91, 0.95]);
  drawText(54, 670, "INVOICE OVERVIEW", 9, true, [0.39, 0.45, 0.55]);

  drawText(54, 650, "Vendor:", 9, false, [0.45, 0.5, 0.6]);
  drawText(54, 636, truncateText(invoice.vendorName || "N/A", 32), 10, true);

  drawText(230, 650, "Vendor Tax ID:", 9, false, [0.45, 0.5, 0.6]);
  drawText(230, 636, invoice.vendorTaxId || "N/A", 10, true);

  drawText(360, 650, "Issue Date:", 9, false, [0.45, 0.5, 0.6]);
  drawText(360, 636, formatDate(invoice.invoiceDate), 10, true);

  drawText(470, 650, "Due Date:", 9, false, [0.45, 0.5, 0.6]);
  drawText(470, 636, formatDate(invoice.dueDate), 10, true);

  drawText(54, 614, "Payment Terms:", 9, false, [0.45, 0.5, 0.6]);
  drawText(54, 600, invoice.paymentTerms || "Net 30", 10, true);

  drawText(230, 614, "Currency:", 9, false, [0.45, 0.5, 0.6]);
  drawText(230, 600, invoice.currency || "USD", 10, true);

  drawText(360, 614, "PO Reference:", 9, false, [0.45, 0.5, 0.6]);
  drawText(360, 600, invoice.poNumber || "None", 10, true);

  const uploadedByName =
    typeof invoice.uploadedBy === "object" && invoice.uploadedBy !== null
      ? invoice.uploadedBy.name || invoice.uploadedBy.email || "System"
      : invoice.uploadedBy || "System";
  drawText(470, 614, "Uploaded By:", 9, false, [0.45, 0.5, 0.6]);
  drawText(470, 600, truncateText(uploadedByName, 18), 10, true);

  // Line Items Table Header
  let y = 556;
  drawText(40, y, "LINE ITEMS", 9.5, true, [0.06, 0.09, 0.16]);
  y -= 20;
  drawRect(40, y - 4, 532, 20, [0.95, 0.96, 0.98], [0.88, 0.91, 0.95]);
  drawText(50, y + 2, "Description", 9, true, [0.28, 0.33, 0.41]);
  drawText(340, y + 2, "Qty", 9, true, [0.28, 0.33, 0.41]);
  drawText(405, y + 2, "Unit Price", 9, true, [0.28, 0.33, 0.41]);
  drawText(495, y + 2, "Amount", 9, true, [0.28, 0.33, 0.41]);

  const items = Array.isArray(invoice.items) && invoice.items.length > 0
    ? invoice.items
    : [{ description: "Invoice Total", quantity: 1, unitPrice: invoice.totalAmount, amount: invoice.totalAmount }];

  const invCurrency = invoice.currency || "USD";
  y -= 20;
  for (const item of items.slice(0, 14)) {
    drawText(50, y, truncateText(item.description || "Item", 48), 9.5, false);
    drawText(340, y, String(item.quantity ?? 1), 9.5, false);
    drawText(405, y, formatCurrency(item.unitPrice || 0, invCurrency), 9.5, false);
    drawText(495, y, formatCurrency(item.amount || 0, invCurrency), 9.5, true);
    drawLine(40, y - 6, 572, y - 6);
    y -= 22;
    if (y < 180) break;
  }

  // Totals Box
  y = Math.max(y - 10, 150);
  drawRect(360, y - 54, 212, 66, [0.98, 0.99, 1], [0.88, 0.91, 0.95]);
  drawText(374, y - 6, "Subtotal:", 9.5, false, [0.39, 0.45, 0.55]);
  drawText(485, y - 6, formatCurrency(invoice.subtotal ?? invoice.totalAmount, invCurrency), 9.5, true);
  drawText(374, y - 22, "Tax:", 9.5, false, [0.39, 0.45, 0.55]);
  drawText(485, y - 22, formatCurrency(invoice.taxAmount || 0, invCurrency), 9.5, true);
  drawLine(374, y - 30, 558, y - 30, [0.8, 0.84, 0.9]);
  drawText(374, y - 45, "Total Amount:", 10.5, true, [0.06, 0.09, 0.16]);
  drawText(485, y - 45, formatCurrency(invoice.totalAmount || 0, invCurrency), 10.5, true, [0.02, 0.59, 0.41]);

  // Approval Summary on Left
  const lastApproval =
    invoice.approvalHistory && invoice.approvalHistory.length > 0
      ? invoice.approvalHistory[invoice.approvalHistory.length - 1]
      : null;
  drawRect(40, y - 54, 304, 66, [0.98, 0.99, 1], [0.88, 0.91, 0.95]);
  drawText(54, y - 6, "APPROVAL STATUS", 9, true, [0.39, 0.45, 0.55]);
  if (invoice.status === "approved" || invoice.status === "paid") {
    const approverText = lastApproval
      ? `${lastApproval.approverName} (${getRoleDisplayName(lastApproval.approverRole)})`
      : getRoleDisplayName(invoice.requiredApprovalRole || "finance");
    drawText(54, y - 24, `Approved By: ${truncateText(approverText, 36)}`, 9.5, true, [0.02, 0.47, 0.34]);
    drawText(54, y - 40, `Status: ${statusLabel}`, 9, false, [0.39, 0.45, 0.55]);
  } else {
    const reqRole = getRoleDisplayName(invoice.requiredApprovalRole || "finance");
    drawText(54, y - 24, `Status: ${statusLabel}`, 9.5, true);
    drawText(54, y - 40, `Required Approver: ${reqRole}`, 9, false, [0.39, 0.45, 0.55]);
  }

  // Footer
  drawLine(40, 54, 572, 54);
  drawText(
    40,
    38,
    `Generated by FinPilot AI on ${new Date().toISOString().split("T")[0]}`,
    8.5,
    false,
    [0.45, 0.5, 0.6]
  );

  const safeNum = String(invoice.invoiceNumber || invoice._id || "invoice").replace(/[^a-zA-Z0-9-_]/g, "_");
  triggerPdfDownload(cmds, `Invoice-${safeNum}.pdf`);
}

function triggerPdfDownload(cmds: string[], filename: string): void {
  const streamContent = cmds.join("\n");

  const objects: string[] = [
    "1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n",
    "2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n",
    "3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R /F2 5 0 R >> >> /Contents 6 0 R >>\nendobj\n",
    "4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n",
    "5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>\nendobj\n",
    `6 0 obj\n<< /Length ${streamContent.length} >>\nstream\n${streamContent}\nendstream\nendobj\n`,
  ];

  let pdf = "%PDF-1.4\n";
  const offsets: number[] = [0];
  for (const obj of objects) {
    offsets.push(pdf.length);
    pdf += obj;
  }

  const xrefStart = pdf.length;
  pdf += `xref\n0 ${objects.length + 1}\n`;
  pdf += "0000000000 65535 f \n";
  for (let i = 1; i <= objects.length; i++) {
    pdf += `${String(offsets[i]).padStart(10, "0")} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF`;

  const blob = new Blob([pdf], { type: "application/pdf" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * Generates a clean PDF 1.4 document for a Purchase Order and triggers download.
 */
export function downloadPurchaseOrderPdf(po: IPurchaseOrder): void {
  const cmds: string[] = [];

  const drawText = (
    x: number,
    y: number,
    text: string,
    size = 10,
    bold = false,
    rgb: [number, number, number] = [0.06, 0.09, 0.16]
  ) => {
    const font = bold ? "/F2" : "/F1";
    cmds.push(
      `BT ${font} ${size} Tf ${rgb[0]} ${rgb[1]} ${rgb[2]} rg 1 0 0 1 ${x} ${y} Tm (${sanitizePdfText(
        text
      )}) Tj ET`
    );
  };

  const drawRect = (
    x: number,
    y: number,
    w: number,
    h: number,
    fillRgb?: [number, number, number],
    strokeRgb?: [number, number, number]
  ) => {
    if (fillRgb && strokeRgb) {
      cmds.push(
        `${fillRgb[0]} ${fillRgb[1]} ${fillRgb[2]} rg ${strokeRgb[0]} ${strokeRgb[1]} ${strokeRgb[2]} RG 0.8 w ${x} ${y} ${w} ${h} re B`
      );
    } else if (fillRgb) {
      cmds.push(`${fillRgb[0]} ${fillRgb[1]} ${fillRgb[2]} rg ${x} ${y} ${w} ${h} re f`);
    } else if (strokeRgb) {
      cmds.push(`${strokeRgb[0]} ${strokeRgb[1]} ${strokeRgb[2]} RG 0.8 w ${x} ${y} ${w} ${h} re S`);
    }
  };

  const drawLine = (x1: number, y1: number, x2: number, y2: number, rgb: [number, number, number] = [0.89, 0.91, 0.94]) => {
    cmds.push(`${rgb[0]} ${rgb[1]} ${rgb[2]} RG 0.7 w ${x1} ${y1} m ${x2} ${y2} l S`);
  };

  drawRect(0, 712, 612, 80, [0.06, 0.09, 0.16]);
  drawText(40, 756, "FinPilot AI", 18, true, [1, 1, 1]);
  drawText(40, 736, "Authorized Purchase Order Record", 9, false, [0.64, 0.72, 0.82]);

  const statusLabel = String(po.status || "open").replace(/_/g, " ").toUpperCase();
  drawText(410, 756, `PO #${po.poNumber || "N/A"}`, 13, true, [0.2, 0.83, 0.6]);
  drawText(410, 736, `Status: ${statusLabel}`, 9.5, true, [1, 1, 1]);

  drawRect(40, 616, 532, 74, [0.98, 0.99, 1], [0.88, 0.91, 0.95]);
  drawText(54, 670, "PURCHASE ORDER OVERVIEW", 9, true, [0.39, 0.45, 0.55]);

  drawText(54, 650, "Vendor:", 9, false, [0.45, 0.5, 0.6]);
  drawText(54, 634, truncateText(po.vendorName || "N/A", 32), 10, true);

  drawText(260, 650, "Order Date:", 9, false, [0.45, 0.5, 0.6]);
  drawText(260, 634, formatDate(po.orderDate), 10, true);

  drawText(380, 650, "Currency:", 9, false, [0.45, 0.5, 0.6]);
  drawText(380, 634, (po as { currency?: string }).currency || "USD", 10, true);

  drawText(465, 650, "Total Authorized:", 9, false, [0.45, 0.5, 0.6]);
  drawText(465, 634, formatCurrency(po.totalAmount || 0), 10.5, true, [0.02, 0.59, 0.41]);

  let y = 584;
  drawText(40, y, "AUTHORIZED LINE ITEMS", 9.5, true, [0.06, 0.09, 0.16]);
  y -= 20;
  drawRect(40, y - 4, 532, 20, [0.95, 0.96, 0.98], [0.88, 0.91, 0.95]);
  drawText(50, y + 2, "Description", 9, true, [0.28, 0.33, 0.41]);
  drawText(340, y + 2, "Qty", 9, true, [0.28, 0.33, 0.41]);
  drawText(405, y + 2, "Unit Price", 9, true, [0.28, 0.33, 0.41]);
  drawText(495, y + 2, "Amount", 9, true, [0.28, 0.33, 0.41]);

  const items = Array.isArray(po.items) && po.items.length > 0
    ? po.items
    : [{ description: "Authorized Purchase Order", quantity: 1, unitPrice: po.totalAmount, amount: po.totalAmount }];

  y -= 20;
  for (const item of items.slice(0, 14)) {
    drawText(50, y, truncateText(item.description || "Item", 48), 9.5, false);
    drawText(340, y, String(item.quantity ?? 1), 9.5, false);
    drawText(405, y, formatCurrency(item.unitPrice || 0), 9.5, false);
    drawText(495, y, formatCurrency(item.amount || 0), 9.5, true);
    drawLine(40, y - 6, 572, y - 6);
    y -= 22;
    if (y < 180) break;
  }

  y = Math.max(y - 12, 150);
  if (po.notes) {
    drawRect(40, y - 44, 330, 56, [0.98, 0.99, 1], [0.88, 0.91, 0.95]);
    drawText(54, y - 6, "NOTES", 9, true, [0.39, 0.45, 0.55]);
    drawText(54, y - 24, truncateText(po.notes, 56), 9, false);
  }

  drawRect(384, y - 44, 188, 56, [0.98, 0.99, 1], [0.88, 0.91, 0.95]);
  drawText(398, y - 8, "TOTAL AUTHORIZED", 9, true, [0.39, 0.45, 0.55]);
  drawText(398, y - 30, formatCurrency(po.totalAmount || 0), 13, true, [0.02, 0.59, 0.41]);

  drawLine(40, 54, 572, 54);
  drawText(
    40,
    38,
    `Generated by FinPilot AI on ${new Date().toISOString().split("T")[0]}`,
    8.5,
    false,
    [0.45, 0.5, 0.6]
  );

  const safeNum = String(po.poNumber || po._id || "po").replace(/[^a-zA-Z0-9-_]/g, "_");
  triggerPdfDownload(cmds, `PO-${safeNum}.pdf`);
}

export function downloadVendorPayablesPdf(
  vendorPayables: Array<{
    vendor: string;
    invoiceCount: number;
    pendingCount: number;
    totalAmount: number;
  }>,
  totalSpend: number
): void {
  const cmds: string[] = [];
  const drawText = (
    x: number,
    y: number,
    text: string,
    size = 10,
    bold = false,
    rgb: [number, number, number] = [0.06, 0.09, 0.16]
  ) => {
    const font = bold ? "/F2" : "/F1";
    cmds.push(
      `BT ${font} ${size} Tf ${rgb[0]} ${rgb[1]} ${rgb[2]} rg 1 0 0 1 ${x} ${y} Tm (${sanitizePdfText(
        text
      )}) Tj ET`
    );
  };
  const drawRect = (
    x: number,
    y: number,
    w: number,
    h: number,
    fillRgb?: [number, number, number],
    strokeRgb?: [number, number, number]
  ) => {
    if (fillRgb && strokeRgb) {
      cmds.push(
        `${fillRgb[0]} ${fillRgb[1]} ${fillRgb[2]} rg ${strokeRgb[0]} ${strokeRgb[1]} ${strokeRgb[2]} RG 0.8 w ${x} ${y} ${w} ${h} re B`
      );
    } else if (fillRgb) {
      cmds.push(`${fillRgb[0]} ${fillRgb[1]} ${fillRgb[2]} rg ${x} ${y} ${w} ${h} re f`);
    } else if (strokeRgb) {
      cmds.push(`${strokeRgb[0]} ${strokeRgb[1]} ${strokeRgb[2]} RG 0.8 w ${x} ${y} ${w} ${h} re S`);
    }
  };
  const drawLine = (x1: number, y1: number, x2: number, y2: number, rgb: [number, number, number] = [0.89, 0.91, 0.94]) => {
    cmds.push(`${rgb[0]} ${rgb[1]} ${rgb[2]} RG 0.7 w ${x1} ${y1} m ${x2} ${y2} l S`);
  };

  drawRect(0, 712, 612, 80, [0.06, 0.09, 0.16]);
  drawText(40, 756, "FinPilot AI", 18, true, [1, 1, 1]);
  drawText(40, 736, "Vendor-Wise Spend & Liability Report", 9.5, false, [0.64, 0.72, 0.82]);
  drawText(415, 756, "VENDOR PAYABLES", 12, true, [0.2, 0.83, 0.6]);
  drawText(415, 736, `Total: ${formatCurrency(totalSpend)}`, 10, true, [1, 1, 1]);

  let y = 670;
  drawRect(40, y - 4, 532, 22, [0.95, 0.96, 0.98], [0.88, 0.91, 0.95]);
  drawText(50, y + 3, "Vendor Name", 9, true, [0.28, 0.33, 0.41]);
  drawText(275, y + 3, "Invoices", 9, true, [0.28, 0.33, 0.41]);
  drawText(345, y + 3, "Pending", 9, true, [0.28, 0.33, 0.41]);
  drawText(425, y + 3, "Total Spend", 9, true, [0.28, 0.33, 0.41]);
  drawText(520, y + 3, "Share", 9, true, [0.28, 0.33, 0.41]);

  y -= 24;
  for (const v of vendorPayables.slice(0, 20)) {
    const share = totalSpend > 0 ? `${((v.totalAmount / totalSpend) * 100).toFixed(1)}%` : "0%";
    drawText(50, y, truncateText(v.vendor || "Unknown", 34), 9.5, true);
    drawText(285, y, String(v.invoiceCount || 0), 9.5, false);
    drawText(355, y, String(v.pendingCount || 0), 9.5, false);
    drawText(425, y, formatCurrency(v.totalAmount || 0), 9.5, true);
    drawText(520, y, share, 9.5, false);
    drawLine(40, y - 6, 572, y - 6);
    y -= 24;
    if (y < 90) break;
  }

  drawLine(40, 54, 572, 54);
  drawText(
    40,
    38,
    `Generated by FinPilot AI on ${new Date().toISOString().split("T")[0]}`,
    8.5,
    false,
    [0.45, 0.5, 0.6]
  );

  const today = new Date().toISOString().split("T")[0];
  triggerPdfDownload(cmds, `vendor-payables-${today}.pdf`);
}

export function downloadOverdueAuditPdf(
  overdueList: Array<{
    invoiceNumber: string;
    vendorName: string;
    dueDate: string | Date;
    daysOverdue: number;
    totalAmount: number;
    status: string;
  }>
): void {
  const cmds: string[] = [];
  const drawText = (
    x: number,
    y: number,
    text: string,
    size = 10,
    bold = false,
    rgb: [number, number, number] = [0.06, 0.09, 0.16]
  ) => {
    const font = bold ? "/F2" : "/F1";
    cmds.push(
      `BT ${font} ${size} Tf ${rgb[0]} ${rgb[1]} ${rgb[2]} rg 1 0 0 1 ${x} ${y} Tm (${sanitizePdfText(
        text
      )}) Tj ET`
    );
  };
  const drawRect = (
    x: number,
    y: number,
    w: number,
    h: number,
    fillRgb?: [number, number, number],
    strokeRgb?: [number, number, number]
  ) => {
    if (fillRgb && strokeRgb) {
      cmds.push(
        `${fillRgb[0]} ${fillRgb[1]} ${fillRgb[2]} rg ${strokeRgb[0]} ${strokeRgb[1]} ${strokeRgb[2]} RG 0.8 w ${x} ${y} ${w} ${h} re B`
      );
    } else if (fillRgb) {
      cmds.push(`${fillRgb[0]} ${fillRgb[1]} ${fillRgb[2]} rg ${x} ${y} ${w} ${h} re f`);
    } else if (strokeRgb) {
      cmds.push(`${strokeRgb[0]} ${strokeRgb[1]} ${strokeRgb[2]} RG 0.8 w ${x} ${y} ${w} ${h} re S`);
    }
  };
  const drawLine = (x1: number, y1: number, x2: number, y2: number, rgb: [number, number, number] = [0.89, 0.91, 0.94]) => {
    cmds.push(`${rgb[0]} ${rgb[1]} ${rgb[2]} RG 0.7 w ${x1} ${y1} m ${x2} ${y2} l S`);
  };

  const totalOverdue = overdueList.reduce((s, i) => s + (Number(i.totalAmount) || 0), 0);

  drawRect(0, 712, 612, 80, [0.06, 0.09, 0.16]);
  drawText(40, 756, "FinPilot AI", 18, true, [1, 1, 1]);
  drawText(40, 736, "Overdue Invoices Audit Report", 9.5, false, [0.64, 0.72, 0.82]);
  drawText(405, 756, `OVERDUE AUDIT (${overdueList.length})`, 11.5, true, [0.98, 0.44, 0.52]);
  drawText(405, 736, `Total: ${formatCurrency(totalOverdue)}`, 10, true, [1, 1, 1]);

  let y = 670;
  drawRect(40, y - 4, 532, 22, [0.95, 0.96, 0.98], [0.88, 0.91, 0.95]);
  drawText(50, y + 3, "Invoice #", 9, true, [0.28, 0.33, 0.41]);
  drawText(145, y + 3, "Vendor", 9, true, [0.28, 0.33, 0.41]);
  drawText(305, y + 3, "Due Date", 9, true, [0.28, 0.33, 0.41]);
  drawText(390, y + 3, "Days Late", 9, true, [0.28, 0.33, 0.41]);
  drawText(475, y + 3, "Amount", 9, true, [0.28, 0.33, 0.41]);

  y -= 24;
  if (overdueList.length === 0) {
    drawText(50, y, "No overdue invoices found for the selected period.", 10, false, [0.39, 0.45, 0.55]);
  } else {
    for (const inv of overdueList.slice(0, 20)) {
      drawText(50, y, truncateText(inv.invoiceNumber || "N/A", 14), 9.5, true);
      drawText(145, y, truncateText(inv.vendorName || "Unknown", 24), 9.5, false);
      drawText(305, y, formatDate(inv.dueDate), 9.5, false);
      drawText(395, y, `${inv.daysOverdue || 0}d`, 9.5, true, [0.88, 0.11, 0.28]);
      drawText(475, y, formatCurrency(inv.totalAmount || 0), 9.5, true);
      drawLine(40, y - 6, 572, y - 6);
      y -= 24;
      if (y < 90) break;
    }
  }

  drawLine(40, 54, 572, 54);
  drawText(
    40,
    38,
    `Generated by FinPilot AI on ${new Date().toISOString().split("T")[0]}`,
    8.5,
    false,
    [0.45, 0.5, 0.6]
  );

  const today = new Date().toISOString().split("T")[0];
  triggerPdfDownload(cmds, `overdue-audit-${today}.pdf`);
}

export function downloadAllVendorsPdf(vendors: IVendor[]): void {
  const cmds: string[] = [];
  const drawText = (
    x: number,
    y: number,
    text: string,
    size = 10,
    bold = false,
    rgb: [number, number, number] = [0.06, 0.09, 0.16]
  ) => {
    const font = bold ? "/F2" : "/F1";
    cmds.push(
      `BT ${font} ${size} Tf ${rgb[0]} ${rgb[1]} ${rgb[2]} rg 1 0 0 1 ${x} ${y} Tm (${sanitizePdfText(
        text
      )}) Tj ET`
    );
  };
  const drawRect = (
    x: number,
    y: number,
    w: number,
    h: number,
    fillRgb?: [number, number, number],
    strokeRgb?: [number, number, number]
  ) => {
    if (fillRgb && strokeRgb) {
      cmds.push(
        `${fillRgb[0]} ${fillRgb[1]} ${fillRgb[2]} rg ${strokeRgb[0]} ${strokeRgb[1]} ${strokeRgb[2]} RG 0.8 w ${x} ${y} ${w} ${h} re B`
      );
    } else if (fillRgb) {
      cmds.push(`${fillRgb[0]} ${fillRgb[1]} ${fillRgb[2]} rg ${x} ${y} ${w} ${h} re f`);
    } else if (strokeRgb) {
      cmds.push(`${strokeRgb[0]} ${strokeRgb[1]} ${strokeRgb[2]} RG 0.8 w ${x} ${y} ${w} ${h} re S`);
    }
  };
  const drawLine = (x1: number, y1: number, x2: number, y2: number, rgb: [number, number, number] = [0.89, 0.91, 0.94]) => {
    cmds.push(`${rgb[0]} ${rgb[1]} ${rgb[2]} RG 0.7 w ${x1} ${y1} m ${x2} ${y2} l S`);
  };

  const totalSpend = vendors.reduce((s, v) => s + (Number(v.totalSpend) || 0), 0);

  drawRect(0, 712, 612, 80, [0.06, 0.09, 0.16]);
  drawText(40, 756, "FinPilot AI", 18, true, [1, 1, 1]);
  drawText(40, 736, "Approved Vendor Directory & Spend Summary", 9.5, false, [0.64, 0.72, 0.82]);
  drawText(415, 756, `VENDORS (${vendors.length})`, 12, true, [0.2, 0.83, 0.6]);
  drawText(415, 736, `Total Spend: ${formatCurrency(totalSpend)}`, 10, true, [1, 1, 1]);

  let y = 670;
  drawRect(40, y - 4, 532, 22, [0.95, 0.96, 0.98], [0.88, 0.91, 0.95]);
  drawText(50, y + 3, "Code", 9, true, [0.28, 0.33, 0.41]);
  drawText(115, y + 3, "Vendor Name", 9, true, [0.28, 0.33, 0.41]);
  drawText(295, y + 3, "Tax ID", 9, true, [0.28, 0.33, 0.41]);
  drawText(375, y + 3, "Terms", 9, true, [0.28, 0.33, 0.41]);
  drawText(435, y + 3, "Status", 9, true, [0.28, 0.33, 0.41]);
  drawText(500, y + 3, "Total Spend", 9, true, [0.28, 0.33, 0.41]);

  y -= 24;
  for (const v of vendors.slice(0, 15)) {
    const isActive = (v.status || "active") === "active";
    const location = [v.address?.city, v.address?.state, v.address?.country]
      .filter(Boolean)
      .join(", ");
    drawText(50, y, truncateText(v.vendorCode || "N/A", 10), 9, true);
    drawText(115, y, truncateText(v.name || "Unknown", 26), 9.5, true);
    drawText(295, y, truncateText(v.taxId || "N/A", 12), 9, false);
    drawText(375, y, truncateText(v.paymentTerms || "Net 30", 10), 9, false);
    drawText(
      435,
      y,
      isActive ? "Active" : "Inactive",
      9,
      true,
      isActive ? [0.02, 0.59, 0.41] : [0.45, 0.5, 0.6]
    );
    drawText(500, y, formatCurrency(v.totalSpend || 0), 9.5, true);
    drawText(
      115,
      y - 13,
      `Email: ${truncateText(v.email || "N/A", 32)}   |   Location: ${truncateText(location || "N/A", 30)}`,
      8.2,
      false,
      [0.39, 0.45, 0.55]
    );
    drawLine(40, y - 21, 572, y - 21);
    y -= 37;
    if (y < 90) break;
  }

  drawLine(40, 54, 572, 54);
  drawText(
    40,
    38,
    `Generated by FinPilot AI on ${new Date().toISOString().split("T")[0]}`,
    8.5,
    false,
    [0.45, 0.5, 0.6]
  );

  const today = new Date().toISOString().split("T")[0];
  triggerPdfDownload(cmds, `vendors-directory-${today}.pdf`);
}

export function downloadSingleVendorPdf(vendor: IVendor): void {
  const cmds: string[] = [];
  const drawText = (
    x: number,
    y: number,
    text: string,
    size = 10,
    bold = false,
    rgb: [number, number, number] = [0.06, 0.09, 0.16]
  ) => {
    const font = bold ? "/F2" : "/F1";
    cmds.push(
      `BT ${font} ${size} Tf ${rgb[0]} ${rgb[1]} ${rgb[2]} rg 1 0 0 1 ${x} ${y} Tm (${sanitizePdfText(
        text
      )}) Tj ET`
    );
  };
  const drawRect = (
    x: number,
    y: number,
    w: number,
    h: number,
    fillRgb?: [number, number, number],
    strokeRgb?: [number, number, number]
  ) => {
    if (fillRgb && strokeRgb) {
      cmds.push(
        `${fillRgb[0]} ${fillRgb[1]} ${fillRgb[2]} rg ${strokeRgb[0]} ${strokeRgb[1]} ${strokeRgb[2]} RG 0.8 w ${x} ${y} ${w} ${h} re B`
      );
    } else if (fillRgb) {
      cmds.push(`${fillRgb[0]} ${fillRgb[1]} ${fillRgb[2]} rg ${x} ${y} ${w} ${h} re f`);
    } else if (strokeRgb) {
      cmds.push(`${strokeRgb[0]} ${strokeRgb[1]} ${strokeRgb[2]} RG 0.8 w ${x} ${y} ${w} ${h} re S`);
    }
  };
  const drawLine = (x1: number, y1: number, x2: number, y2: number, rgb: [number, number, number] = [0.89, 0.91, 0.94]) => {
    cmds.push(`${rgb[0]} ${rgb[1]} ${rgb[2]} RG 0.7 w ${x1} ${y1} m ${x2} ${y2} l S`);
  };

  const isActive = (vendor.status || "active") === "active";
  const location = [vendor.address?.city, vendor.address?.state, vendor.address?.country]
    .filter(Boolean)
    .join(", ");

  drawRect(0, 712, 612, 80, [0.06, 0.09, 0.16]);
  drawText(40, 756, "FinPilot AI", 18, true, [1, 1, 1]);
  drawText(40, 736, "Vendor Profile & Financial Summary", 9.5, false, [0.64, 0.72, 0.82]);
  drawText(415, 756, `CODE: ${vendor.vendorCode || "N/A"}`, 12, true, [0.2, 0.83, 0.6]);
  drawText(415, 736, `Status: ${isActive ? "ACTIVE" : "INACTIVE"}`, 9.5, true, [1, 1, 1]);

  drawRect(40, 562, 532, 126, [0.98, 0.99, 1], [0.88, 0.91, 0.95]);
  drawText(54, 668, "VENDOR DETAILS", 9, true, [0.39, 0.45, 0.55]);

  drawText(54, 646, "Vendor Name:", 9, false, [0.45, 0.5, 0.6]);
  drawText(54, 630, truncateText(vendor.name || "Unknown", 36), 11, true);

  drawText(320, 646, "Tax ID / EIN:", 9, false, [0.45, 0.5, 0.6]);
  drawText(320, 630, vendor.taxId || "N/A", 10.5, true);

  drawText(54, 604, "Billing Email:", 9, false, [0.45, 0.5, 0.6]);
  drawText(54, 588, truncateText(vendor.email || "N/A", 36), 10, true);

  drawText(320, 604, "Location:", 9, false, [0.45, 0.5, 0.6]);
  drawText(320, 588, truncateText(location || "N/A", 34), 10, true);

  // Financial Summary Cards
  drawRect(40, 456, 166, 82, [0.98, 0.99, 1], [0.88, 0.91, 0.95]);
  drawText(54, 518, "PAYMENT TERMS", 8.5, true, [0.39, 0.45, 0.55]);
  drawText(54, 488, vendor.paymentTerms || "Net 30", 13, true);

  drawRect(223, 456, 166, 82, [0.98, 0.99, 1], [0.88, 0.91, 0.95]);
  drawText(237, 518, "OVERDUE / OUTSTANDING", 8.5, true, [0.39, 0.45, 0.55]);
  drawText(
    237,
    488,
    formatCurrency((vendor.overdueBalance || 0) > 0 ? vendor.overdueBalance || 0 : vendor.outstandingBalance || 0),
    13,
    true,
    (vendor.overdueBalance || 0) > 0 ? [0.88, 0.11, 0.28] : [0.06, 0.09, 0.16]
  );

  drawRect(406, 456, 166, 82, [0.93, 0.99, 0.96], [0.65, 0.95, 0.82]);
  drawText(420, 518, "TOTAL SPEND", 8.5, true, [0.02, 0.47, 0.34]);
  drawText(420, 488, formatCurrency(vendor.totalSpend || 0), 13, true, [0.02, 0.47, 0.34]);

  drawLine(40, 54, 572, 54);
  drawText(
    40,
    38,
    `Generated by FinPilot AI on ${new Date().toISOString().split("T")[0]}`,
    8.5,
    false,
    [0.45, 0.5, 0.6]
  );

  const safeCode = String(vendor.vendorCode || vendor.name || "vendor").replace(/[^a-zA-Z0-9-_]/g, "_");
  triggerPdfDownload(cmds, `Vendor-${safeCode}.pdf`);
}
