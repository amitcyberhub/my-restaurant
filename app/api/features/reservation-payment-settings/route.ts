
import { NextResponse } from "next/server";
import { requireRole } from "../../../../lib/server-auth";

export const runtime = "nodejs";

// Only Owner can view payment settings
export async function GET(req: Request) {
  try {
    const { db } = await requireRole(req, ["owner"]);

    const { data, error } = await db
      .from("reservation_payment_settings")
      .select("*")
      .eq("id", 1)
      .single();

    if (error) throw error;

    return NextResponse.json({ settings: data });
  } catch (error: any) {
    return NextResponse.json(
      { error: error.message || "Could not load payment settings." },
      { status: error.status || 500 }
    );
  }
}

// Only Owner can update payment settings
export async function PUT(req: Request) {
  try {
    const { db } = await requireRole(req, ["owner"]);
    const body = await req.json();

    const bookingFee = Number(body.booking_fee);
    const customAmount = Number(body.custom_amount);
    const paymentMode = String(body.payment_mode || "");

    const allowedModes = [
      "none",
      "half",
      "full",
      "fixed",
      "per_person",
    ];

    if (
      !Number.isFinite(bookingFee) ||
      bookingFee < 0 ||
      bookingFee > 10000000
    ) {
      return NextResponse.json(
        { error: "Enter a valid Table Booking Fee." },
        { status: 400 }
      );
    }

    if (
      !Number.isFinite(customAmount) ||
      customAmount < 0 ||
      customAmount > 10000000
    ) {
      return NextResponse.json(
        { error: "Enter a valid Custom Amount." },
        { status: 400 }
      );
    }

    if (!allowedModes.includes(paymentMode)) {
      return NextResponse.json(
        { error: "Invalid payment mode." },
        { status: 400 }
      );
    }

    if (
      (paymentMode === "fixed" || paymentMode === "per_person") &&
      customAmount <= 0
    ) {
      return NextResponse.json(
        { error: "Custom Amount must be greater than zero." },
        { status: 400 }
      );
    }

    const { data, error } = await db
      .from("reservation_payment_settings")
      .update({
        booking_fee: bookingFee,
        payment_mode: paymentMode,
        custom_amount: customAmount,
        updated_at: new Date().toISOString(),
      })
      .eq("id", 1)
      .select()
      .single();

    if (error) throw error;

    return NextResponse.json({
      settings: data,
      message: "Reservation payment settings saved successfully.",
    });
  } catch (error: any) {
    return NextResponse.json(
      { error: error.message || "Could not save payment settings." },
      { status: error.status || 500 }
    );
  }
}
