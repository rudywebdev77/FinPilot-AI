import { NextRequest, NextResponse } from "next/server";
import { mockStore } from "@/lib/db/mockStore";
import { Vendor } from "@/lib/models/Vendor";
import { connectToDatabase } from "@/lib/db/mongodb";

export async function GET(req: NextRequest) {
  const conn = await connectToDatabase();
  if (conn) {
    try {
      const vendors = await Vendor.find().sort({ totalSpend: -1 });
      return NextResponse.json({ success: true, vendors });
    } catch {}
  }
  const vendors = mockStore.getVendors();
  return NextResponse.json({ success: true, vendors });
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { name, vendorCode, taxId, email, paymentTerms } = body;

    // Server-side validation
    if (!name || typeof name !== "string" || name.trim().length < 2) {
      return NextResponse.json(
        { error: "Vendor name is required (at least 2 characters)." },
        { status: 400 }
      );
    }

    if (!vendorCode || typeof vendorCode !== "string" || vendorCode.trim().length < 2) {
      return NextResponse.json(
        { error: "Vendor code is required." },
        { status: 400 }
      );
    }

    if (!taxId || typeof taxId !== "string" || taxId.trim().length < 4) {
      return NextResponse.json(
        { error: "A valid Tax ID / EIN is required." },
        { status: 400 }
      );
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!email || !emailRegex.test(email.trim())) {
      return NextResponse.json(
        { error: "A valid billing email address is required." },
        { status: 400 }
      );
    }

    const cleanData = {
      name: name.trim(),
      vendorCode: vendorCode.trim().toUpperCase(),
      taxId: taxId.trim(),
      email: email.trim().toLowerCase(),
      paymentTerms: paymentTerms || "Net 30",
    };

    let newVendor: any = null;
    const conn = await connectToDatabase();
    if (conn) {
      try {
        newVendor = await Vendor.create(cleanData);
      } catch {}
    }
    if (!newVendor) {
      newVendor = mockStore.createVendor(cleanData);
    }
    return NextResponse.json({ success: true, vendor: newVendor }, { status: 201 });
  } catch (error: any) {
    return NextResponse.json({ error: error.message || "Failed to create vendor" }, { status: 500 });
  }
}
