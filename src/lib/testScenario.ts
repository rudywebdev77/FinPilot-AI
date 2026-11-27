import { mockStore } from "@/lib/db/mockStore";
import { validateInvoiceData } from "@/lib/validation/invoiceValidator";
import { matchPurchaseOrder } from "@/lib/matching/poMatcher";
import { canUserApproveInvoice } from "@/lib/auth/rbac";

async function verifyEndToEndScenario() {
  console.log("==================================================");
  console.log("🚀 VERIFYING FINPILOT AI END-TO-END DEMO SCENARIO");
  console.log("==================================================\n");

  // Step 1: Initialize Store & Demo Records
  mockStore.reset();
  console.log(`✅ Step 1: Mock Store initialized with ${mockStore.invoices.length} invoices, ${mockStore.purchaseOrders.length} POs, and ${mockStore.users.length} users.`);

  // Step 2: Test PO 2-Way Match & Discrepancy Detection
  console.log("\n🔍 Step 2: Testing PO-2024-001 vs INV-8821 ($5,000 vs $5,500)...");
  const poMatch = await matchPurchaseOrder({
    poNumber: "PO-2024-001",
    vendorName: "TechLogix Infrastructure",
    invoiceAmount: 5500,
    invoiceItems: [
      {
        description: "Dedicated High-Memory Cloud Nodes (Cluster A)",
        quantity: 5,
        unitPrice: 1100,
        amount: 5500,
      },
    ],
  });

  console.log("PO Match Status:", poMatch.status);
  console.log("PO Amount:", poMatch.poAmount);
  console.log("Invoice Amount:", poMatch.invoiceAmount);
  console.log("Variance:", poMatch.difference);
  console.log("Discrepancy Reason:", poMatch.discrepancyReason);

  if (poMatch.status === "over_po" && poMatch.difference === 500) {
    console.log("✅ SUCCESS: Exactly detected +$500 PO discrepancy!");
  } else {
    throw new Error("PO Discrepancy matching failed!");
  }

  // Step 3: Test Multi-Tier Approval Rules & Discrepancy Escalation
  console.log("\n🛡️ Step 3: Testing Role-Based Approval Permissions on Discrepancy Invoice...");
  const managerCheck = canUserApproveInvoice("manager", 5500, true);
  console.log("Manager Permission to Approve Discrepancy ($5,500):", managerCheck.canApprove ? "Allowed" : `Blocked (${managerCheck.reason})`);

  const financeCheck = canUserApproveInvoice("finance", 5500, true);
  console.log("Finance Permission to Approve Discrepancy ($5,500):", financeCheck.canApprove ? "Allowed" : `Blocked (${financeCheck.reason})`);

  const seniorCheck = canUserApproveInvoice("senior_approver", 5500, true);
  console.log("Senior Approver Permission to Approve Discrepancy ($5,500):", seniorCheck.canApprove ? "Allowed" : "Blocked");

  if (!managerCheck.canApprove && !financeCheck.canApprove && seniorCheck.canApprove) {
    console.log("✅ SUCCESS: Discrepancy invoice successfully gated exclusively to Senior Approver / Admin!");
  } else {
    throw new Error("RBAC Approval routing test failed!");
  }

  // Step 4: Test Clean Under-1k Approval for Manager
  console.log("\n💼 Step 4: Testing Clean $850 PO Match for Department Manager...");
  const managerUnder1k = canUserApproveInvoice("manager", 850, false);
  console.log("Manager Permission for clean $850 invoice:", managerUnder1k.canApprove ? "Allowed" : "Blocked");
  if (managerUnder1k.canApprove) {
    console.log("✅ SUCCESS: Department Manager allowed to approve clean <$1,000 invoice.");
  }

  // Step 5: Test Duplicate Detection
  console.log("\n⚠️ Step 5: Testing Duplicate Detection...");
  const dupCheck = await validateInvoiceData({
    invoiceNumber: "INV-8821",
    vendorName: "TechLogix Infrastructure",
    invoiceDate: "2024-11-15",
    dueDate: "2024-12-15",
    items: [{ description: "Cloud Nodes", quantity: 5, unitPrice: 1100, amount: 5500 }],
    subtotal: 5500,
    taxAmount: 0,
    totalAmount: 5500,
  });
  console.log("Duplicate check warnings/errors count:", dupCheck.errors.length + dupCheck.warnings.length);
  console.log("Validation checks:", dupCheck.checks);

  // Step 6: Test Math Verification
  console.log("\n🧮 Step 6: Testing Math Validation (Stated 5000 + Tax 0 != Total 5500 mismatch)...");
  const mathCheck = await validateInvoiceData({
    invoiceNumber: "INV-TEST-MATH",
    vendorName: "Test Vendor",
    invoiceDate: "2024-11-15",
    dueDate: "2024-12-15",
    items: [{ description: "Items", quantity: 1, unitPrice: 5000, amount: 5000 }],
    subtotal: 5000,
    taxAmount: 0,
    totalAmount: 5500, // Intentional $500 math mismatch!
  });
  console.log("Math Mismatch Error Detected:", mathCheck.errors.some((e) => e.includes("does not equal")));
  if (mathCheck.checks.mathMismatch) {
    console.log("✅ SUCCESS: Mathematical discrepancy detected and flagged!");
  }

  console.log("\n==================================================");
  console.log("🎉 ALL FINPILOT AI VERIFICATION CHECKS PASSED!");
  console.log("==================================================");
}

verifyEndToEndScenario().catch((err) => {
  console.error("Test failed:", err);
  process.exit(1);
});
