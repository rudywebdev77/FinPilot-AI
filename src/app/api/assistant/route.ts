import { NextRequest, NextResponse } from "next/server";
import { mockStore } from "@/lib/db/mockStore";
import { Invoice } from "@/lib/models/Invoice";
import { Vendor } from "@/lib/models/Vendor";
import { PurchaseOrder } from "@/lib/models/PurchaseOrder";
import { ChatMessage } from "@/lib/models/ChatMessage";
import { connectToDatabase } from "@/lib/db/mongodb";
import { getAuthUser } from "@/lib/auth/rbac";
import { logAudit } from "@/lib/audit/logger";
import { callGemini, getGeminiKey } from "@/lib/ai/gemini";
import { formatCurrency, formatDate, isInvoiceOverdue } from "@/lib/utils";
import { UserRole } from "@/types";

export async function POST(req: NextRequest) {
  try {
    const authUser = getAuthUser(req);
    const userId = authUser?.userId || "usr_demo";
    const userName = authUser?.name || "Demo User";
    const userRole: UserRole = authUser?.role || "accountant";

    const { message, sessionId: rawSessionId } = await req.json();

    if (!message || typeof message !== "string" || message.trim() === "") {
      return NextResponse.json({ error: "Message is required" }, { status: 400 });
    }

    const cleanQuestion = message.trim();
    const sessionId =
      typeof rawSessionId === "string" && rawSessionId.trim()
        ? rawSessionId.trim()
        : `chat_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

    let invoices: any[] = [];
    let vendors: any[] = [];
    let purchaseOrders: any[] = [];

    const conn = await connectToDatabase();
    if (conn) {
      try {
        invoices = await Invoice.find();
        vendors = await Vendor.find();
        purchaseOrders = await PurchaseOrder.find();
      } catch {}
    }

    if (invoices.length === 0) {
      invoices = mockStore.getInvoices();
      vendors = mockStore.getVendors();
      purchaseOrders = mockStore.getPurchaseOrders();
    }

    const snapshotAt = new Date().toISOString();
    const pendingInvoices = invoices.filter((i) => i.status === "pending_approval");
    const approvedInvoices = invoices.filter((i) => i.status === "approved");
    const paidInvoices = invoices.filter((i) => i.status === "paid");
    const totalPayable = invoices
      .filter((i) => ["pending_approval", "approved"].includes(i.status))
      .reduce((sum, i) => sum + (Number(i.totalAmount) || 0), 0);
    const totalPaid = paidInvoices.reduce((sum, i) => sum + (Number(i.totalAmount) || 0), 0);
    const totalSpend = totalPayable + totalPaid;

    const overdueInvoices = invoices.filter((i) => isInvoiceOverdue(i));

    const discrepancyInvoices = invoices.filter(
      (i) =>
        i.poMatchResult?.status === "over_po" ||
        (i.poMatchResult?.difference && i.poMatchResult.difference > 0)
    );

    const duplicateInvoices = invoices.filter(
      (i) =>
        i.validationResult?.checks?.duplicateInvoiceNumber ||
        i.validationResult?.errors?.some((e: string) => e.toLowerCase().includes("duplicate"))
    );

    // Role-scoped context (never include sensitive Tax IDs, emails, or bank details)
    const isAccountant = userRole === "accountant";

    const ledgerContext = {
      snapshotAt,
      totalInvoicesCount: invoices.length,
      totalPayableAmount: totalPayable,
      totalPaidAmount: totalPaid,
      totalValidSpendAmount: totalSpend,
      pendingApprovalCount: pendingInvoices.length,
      pendingApprovalInvoices: pendingInvoices.map((i) => ({
        invoiceNumber: i.invoiceNumber,
        vendorName: i.vendorName,
        amount: i.totalAmount,
        dueDate: i.dueDate,
        ...(isAccountant ? {} : { requiredRole: i.requiredApprovalRole }),
      })),
      overdueCount: overdueInvoices.length,
      overdueInvoices: overdueInvoices.map((i) => ({
        invoiceNumber: i.invoiceNumber,
        vendorName: i.vendorName,
        amount: i.totalAmount,
        dueDate: i.dueDate,
      })),
      discrepancyCount: discrepancyInvoices.length,
      discrepancyInvoices: discrepancyInvoices.map((i) => ({
        invoiceNumber: i.invoiceNumber,
        vendorName: i.vendorName,
        amount: i.totalAmount,
        poNumber: i.poNumber,
        poAmount: i.poMatchResult?.poAmount,
        difference: i.poMatchResult?.difference,
        reason: i.poMatchResult?.discrepancyReason,
      })),
      duplicateCount: duplicateInvoices.length,
      duplicateInvoices: duplicateInvoices.map((i) => ({
        invoiceNumber: i.invoiceNumber,
        vendorName: i.vendorName,
        amount: i.totalAmount,
      })),
      vendorsSummary: vendors.map((v) => ({
        name: v.name,
        code: v.vendorCode,
        status: v.status,
      })),
      // Saare invoices ki chhoti list, taake kisi bhi invoice ke baare mein poocha ja sake
      allInvoices: invoices.slice(0, 100).map((i) => ({
        invoiceNumber: i.invoiceNumber,
        vendorName: i.vendorName,
        amount: i.totalAmount,
        status: i.status,
        dueDate: i.dueDate,
        poNumber: i.poNumber,
      })),
      purchaseOrdersSummary: purchaseOrders.slice(0, 50).map((p) => ({
        poNumber: p.poNumber,
        vendorName: p.vendorName,
        amount: p.totalAmount,
        status: p.status,
      })),
    };

    const snapshotSummary = {
      totalInvoicesCount: invoices.length,
      totalPayableAmount: totalPayable,
      totalPaidAmount: totalPaid,
      totalValidSpendAmount: totalSpend,
      pendingApprovalCount: pendingInvoices.length,
      overdueCount: overdueInvoices.length,
      discrepancyCount: discrepancyInvoices.length,
      duplicateCount: duplicateInvoices.length,
    };

    let reply = "";
    let sources: string[] = [];
    let aiMode: "gemini" | "fallback" = "fallback";
    let aiError = "";

    if (getGeminiKey()) {
      try {
        const systemPrompt = `You are FinPilot AI Financial Assistant, an intelligent accounting copilot.
You have direct, real-time access to the current accounts payable ledger snapshot.
Strict rules:
1. Answers MUST be 100% grounded in the real database snapshot below.
2. Never invent amounts, dates, or vendor names. If the snapshot does not contain the answer, say so.
3. Never expose vendor tax IDs, emails, or bank account details.
4. Be concise, professional, and clear. Format monetary figures in dollars ($).
5. Use simple formatting only: short lines, "- " for bullet points and **bold** for key figures. No tables, no headings.
6. ${isAccountant ? "Do not disclose executive-only approval override or admin user audit data." : "The user may see approval routing details."}

7. Only answer questions about invoices, vendors, purchase orders, approvals and payables. For anything unrelated, politely say you can only help with accounts payable questions.
8. If an invoice, vendor or purchase order the user mentions is not in the snapshot, say it was not found and suggest checking the number or spelling of the name. Never guess.
9. Reply in the same language the user writes in (English or Roman Urdu).

Database Snapshot (${snapshotAt}):
${JSON.stringify(ledgerContext, null, 2)}`;

        reply = await callGemini({
          system: systemPrompt,
          prompt: cleanQuestion,
          temperature: 0.2,
        });
        aiMode = "gemini";
      } catch (e: any) {
        aiError = e.message || "Gemini request failed";
        console.warn("Gemini assistant call failed, using deterministic grounded engine:", aiError);
        reply = "";
      }
    } else {
      aiError = "GEMINI_API_KEY is not configured on the server";
    }

    const q = cleanQuestion.toLowerCase();

    if (!reply) {
      const invMatch = cleanQuestion.match(/\b(INV[-_]?\d+)\b/i);
      const matchedInv = invMatch
        ? invoices.find((i) => i.invoiceNumber?.toLowerCase() === invMatch[1].toLowerCase())
        : null;

      const poMatch = cleanQuestion.match(/\b(PO[-_A-Z0-9]{3,})\b/i);
      const matchedPoNum = poMatch ? poMatch[1] : null;
      const matchedPo = matchedPoNum
        ? purchaseOrders.find((p) => p.poNumber?.toLowerCase() === matchedPoNum.toLowerCase())
        : null;
      const linkedPoInvoices = matchedPoNum
        ? invoices.filter((i) => i.poNumber?.toLowerCase() === matchedPoNum.toLowerCase())
        : [];

      const isGreeting = /^(hi|hello|hey|salam|assalam[\w\s]*|aoa|good\s+(morning|afternoon|evening))[\s!?.]*$/i.test(
        cleanQuestion
      );

      if (matchedInv) {
        sources = [matchedInv.invoiceNumber];
        reply =
          `**Invoice #${matchedInv.invoiceNumber}** (${matchedInv.vendorName}):\n\n` +
          `- **Amount:** ${formatCurrency(matchedInv.totalAmount)}\n` +
          `- **Status:** ${String(matchedInv.status || "").replace(/_/g, " ").toUpperCase()}\n` +
          `- **Due Date:** ${formatDate(matchedInv.dueDate)}` +
          (matchedInv.poNumber ? `\n- **PO Reference:** ${matchedInv.poNumber}` : "");
      } else if (matchedPoNum) {
        if (!matchedPo && linkedPoInvoices.length === 0) {
          reply = `Purchase Order **${matchedPoNum.toUpperCase()}** was not found in the database. Please check the PO number and try again.`;
        } else {
          sources = [
            ...(matchedPo ? [matchedPo.poNumber] : []),
            ...linkedPoInvoices.map((i) => i.invoiceNumber),
          ];
          const poHeader = matchedPo
            ? `**Purchase Order #${matchedPo.poNumber}** (${matchedPo.vendorName}):\n\n` +
              `- **PO Amount:** ${formatCurrency(matchedPo.totalAmount)}\n` +
              `- **PO Status:** ${String(matchedPo.status || "open").replace(/_/g, " ").toUpperCase()}`
            : `**Purchase Order #${matchedPoNum.toUpperCase()}**:`;
          const linkedSection =
            linkedPoInvoices.length > 0
              ? `\n\n**Linked Invoice(s):**\n` +
                linkedPoInvoices
                  .map(
                    (i) =>
                      `- **#${i.invoiceNumber}** (${i.vendorName}): **${formatCurrency(
                        i.totalAmount
                      )}** — ${String(i.status || "").replace(/_/g, " ").toUpperCase()}`
                  )
                  .join("\n")
              : `\n- **Linked Invoices:** None`;
          reply = poHeader + linkedSection;
        }
      } else if (isGreeting) {
        reply =
          `Hello ${userName}! I'm **FinPilot AI Financial Assistant**.\n\n` +
          `Ask me anything about your accounts payable ledger, such as:\n` +
          `- Specific invoices or POs (e.g. *INV-8821* or *PO-2024-003*)\n` +
          `- Total spend, paid invoices, or pending approvals\n` +
          `- Overdue invoices, PO discrepancies, or vendor summaries`;
      } else if (q.includes("vendor") || q.includes("supplier") || q.includes("company")) {
        sources = vendors.slice(0, 10).map((v) => v.name);
        reply =
          `We currently have **${vendors.length} vendor(s)** in the system:\n\n` +
          vendors.map((v) => `- **${v.name}** (${v.status || "active"})`).join("\n");
      } else if (q.includes("paid") || q.includes("payment") || q.includes("spend") || q.includes("kharch")) {
        sources = paidInvoices.map((i) => i.invoiceNumber);
        reply =
          `Total valid spend is **${formatCurrency(totalSpend)}** (**${formatCurrency(totalPaid)}** paid across ${paidInvoices.length} invoice(s), and **${formatCurrency(totalPayable)}** unpaid payable).\n\n` +
          paidInvoices
            .map(
              (i) =>
                `- **#${i.invoiceNumber}** (${i.vendorName}): **${formatCurrency(i.totalAmount)}** — PAID`
            )
            .join("\n");
      } else if (q.includes("owe") || q.includes("payable") || q.includes("how much") || q.includes("kitna") || q.includes("total")) {
        const activePayableInvoices = invoices.filter((i) =>
          ["pending_approval", "approved"].includes(i.status)
        );
        sources = activePayableInvoices.map((i) => i.invoiceNumber);
        reply =
          `According to our live accounting ledger:\n\n` +
          `- **Unpaid Payables:** ${formatCurrency(totalPayable)} (${activePayableInvoices.length} invoices)\n` +
          `- **Paid Invoices:** ${formatCurrency(totalPaid)} (${paidInvoices.length} invoices)\n` +
          `- **Total Valid Spend:** ${formatCurrency(totalSpend)}`;
      } else if (q.includes("overdue") || q.includes("past due")) {
        sources = overdueInvoices.map((i) => i.invoiceNumber);
        if (overdueInvoices.length === 0) {
          reply =
            "There are currently no overdue invoices in the ledger. All scheduled disbursements are within terms.";
        } else {
          reply =
            `We have **${overdueInvoices.length} overdue invoice(s)** requiring immediate attention:\n\n` +
            overdueInvoices
              .map(
                (i) =>
                  `• **Invoice #${i.invoiceNumber}** (${i.vendorName}): **${formatCurrency(
                    i.totalAmount
                  )}** — Due on ${formatDate(i.dueDate)}`
              )
              .join("\n") +
            `\n\nTotal overdue payable: **${formatCurrency(
              overdueInvoices.reduce((s, i) => s + (Number(i.totalAmount) || 0), 0)
            )}**.`;
        }
      } else if (q.includes("duplicate")) {
        sources = duplicateInvoices.map((i) => i.invoiceNumber);
        if (duplicateInvoices.length === 0) {
          reply = "The validation engine has detected 0 duplicate invoices in the active ledger.";
        } else {
          reply =
            `The validation system flagged **${duplicateInvoices.length} duplicate invoice submission(s)**:\n\n` +
            duplicateInvoices
              .map(
                (i) =>
                  `• **Invoice #${i.invoiceNumber}** for **${i.vendorName}** (${formatCurrency(
                    i.totalAmount
                  )}) is a duplicate submission of an existing invoice in the system.`
              )
              .join("\n") +
            `\n\nThese duplicates are blocked from approval to prevent accidental double-payment.`;
        }
      } else if (q.includes("discrepanc") || q.includes("purchase order") || q.includes("variance")) {
        sources = discrepancyInvoices.flatMap((i) =>
          [i.invoiceNumber, i.poNumber].filter(Boolean) as string[]
        );
        if (discrepancyInvoices.length === 0) {
          reply = "No active PO discrepancies detected. All invoices match their corresponding Purchase Orders.";
        } else {
          reply =
            `We have **${discrepancyInvoices.length} invoice(s) with an active Purchase Order discrepancy**:\n\n` +
            discrepancyInvoices
              .map(
                (i) =>
                  `• **Invoice #${i.invoiceNumber}** from **${i.vendorName}**:\n` +
                  `  - PO Reference: **${i.poNumber || "N/A"}**\n` +
                  `  - PO Authorized Amount: **${formatCurrency(i.poMatchResult?.poAmount || 0)}**\n` +
                  `  - Invoice Billed Amount: **${formatCurrency(i.totalAmount)}**\n` +
                  `  - Discrepancy: **+${formatCurrency(i.poMatchResult?.difference || 0)}**\n` +
                  (i.poMatchResult?.discrepancyReason
                    ? `  - Reason: ${i.poMatchResult.discrepancyReason}`
                    : "")
              )
              .join("\n");
        }
      } else if (q.includes("approval") || q.includes("waiting") || q.includes("pending")) {
        sources = pendingInvoices.map((i) => i.invoiceNumber);
        if (pendingInvoices.length === 0) {
          reply = "There are currently **0 invoices** waiting for approval.";
        } else {
          reply =
            `There are **${pendingInvoices.length} invoice(s) waiting for approval**:\n\n` +
            pendingInvoices
              .map(
                (i) =>
                  `• **#${i.invoiceNumber}** (${i.vendorName}): **${formatCurrency(
                    i.totalAmount
                  )}**` +
                  (!isAccountant && i.requiredApprovalRole
                    ? ` → Required Approver: **${String(i.requiredApprovalRole).toUpperCase()}**`
                    : "")
              )
              .join("\n");
        }
      } else if (
        q.includes("summary") ||
        q.includes("snapshot") ||
        q.includes("overview") ||
        q.includes("invoice") ||
        q.includes("report") ||
        q.includes("dashboard") ||
        q.includes("status") ||
        q.includes("po")
      ) {
        sources = invoices.slice(0, 10).map((i) => i.invoiceNumber);
        reply =
          `Here is our current financial snapshot based on live database records:\n\n` +
          `- **Total Valid Spend:** ${formatCurrency(totalSpend)} (**Paid:** ${formatCurrency(totalPaid)}, **Unpaid:** ${formatCurrency(totalPayable)})\n` +
          `- **Invoices Waiting for Approval:** ${pendingInvoices.length}\n` +
          `- **Overdue Invoices:** ${overdueInvoices.length}\n` +
          `- **PO Discrepancies:** ${discrepancyInvoices.length}\n` +
          `- **Duplicate Flags:** ${duplicateInvoices.length}\n\n` +
          `Ask me for specific details like *"PO-2024-003"*, *"INV-8821"*, or *"Which vendors are active?"*!`;
      } else {
        reply =
          `I can only help with **Accounts Payable & Finance** questions (invoices, purchase orders like **PO-2024-003**, vendors, approvals, and spend). Please ask a question related to your FinPilot ledger.`;
      }
    } else {
      // Extract referenced invoice/PO numbers from the AI reply
      const allRefs = [
        ...invoices.map((i) => i.invoiceNumber),
        ...purchaseOrders.map((p) => p.poNumber),
      ].filter(Boolean);
      sources = allRefs.filter((ref) => reply.includes(ref));
      if (sources.length === 0) {
        sources = invoices.slice(0, 5).map((i) => i.invoiceNumber);
      }
    }

    sources = Array.from(new Set(sources));

    // Determine sessionTitle from first message in this session
    let sessionTitle = cleanQuestion.length > 60 ? `${cleanQuestion.slice(0, 57)}...` : cleanQuestion;
    const existingMock = mockStore.getChatMessages({ sessionId, includeHidden: true });
    if (existingMock.length > 0) {
      sessionTitle = existingMock[0].sessionTitle;
    } else if (conn) {
      try {
        const firstDbMsg = await ChatMessage.findOne({ sessionId }).sort({ createdAt: 1 }).lean();
        if (firstDbMsg && (firstDbMsg as any).sessionTitle) {
          sessionTitle = (firstDbMsg as any).sessionTitle;
        }
      } catch {}
    }

    const savedMock = mockStore.addChatMessage({
      userId,
      userName,
      userRole,
      sessionId,
      sessionTitle,
      question: cleanQuestion,
      answer: reply,
      sources,
      snapshotAt,
      snapshotSummary,
      hiddenFromUser: false,
    });

    let savedId = savedMock._id;
    if (conn) {
      try {
        const created = await ChatMessage.create({
          userId,
          userName,
          userRole,
          sessionId,
          sessionTitle,
          question: cleanQuestion,
          answer: reply,
          sources,
          snapshotAt: new Date(snapshotAt),
          snapshotSummary,
          hiddenFromUser: false,
        });
        savedId = String(created._id);
      } catch {}
    }

    await logAudit({
      userId,
      userName,
      userRole,
      action: "AI_ASSISTANT_QUERY",
      entityType: "System",
      entityId: sessionId,
      details: {
        question: cleanQuestion,
        sources,
        snapshotAt,
        summary: `AI query "${sessionTitle}" (${sources.length} source records) by ${userName}`,
      },
    });

    return NextResponse.json({
      success: true,
      reply,
      aiMode,
      ...(aiError ? { aiError } : {}),
      sessionId,
      sessionTitle,
      messageId: savedId,
      sources,
      snapshotAt,
      snapshotSummary,
      groundedData: ledgerContext,
    });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}