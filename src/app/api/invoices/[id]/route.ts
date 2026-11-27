import { NextRequest, NextResponse } from "next/server";
import { mockStore } from "@/lib/db/mockStore";
import { Invoice } from "@/lib/models/Invoice";
import { connectToDatabase } from "@/lib/db/mongodb";

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;

  const conn = await connectToDatabase();
  if (conn) {
    try {
      const invoice = await Invoice.findById(id);
      if (invoice) {
        return NextResponse.json({ success: true, invoice });
      }
    } catch {}
  }

  const mockInvoice = mockStore.getInvoiceById(id);
  if (!mockInvoice) {
    return NextResponse.json({ error: "Invoice not found" }, { status: 404 });
  }

  return NextResponse.json({ success: true, invoice: mockInvoice });
}

export async function PUT(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const updates = await req.json();

  const conn = await connectToDatabase();
  if (conn) {
    try {
      const updated = await Invoice.findByIdAndUpdate(id, updates, { new: true });
      if (updated) {
        return NextResponse.json({ success: true, invoice: updated });
      }
    } catch {}
  }

  const updatedMock = mockStore.updateInvoice(id, updates);
  if (!updatedMock) {
    return NextResponse.json({ error: "Invoice not found" }, { status: 404 });
  }

  return NextResponse.json({ success: true, invoice: updatedMock });
}

export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;

  const conn = await connectToDatabase();
  if (conn) {
    try {
      await Invoice.findByIdAndDelete(id);
    } catch {}
  }
  mockStore.deleteInvoice(id);

  return NextResponse.json({ success: true, message: "Invoice deleted" });
}
