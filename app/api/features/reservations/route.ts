import { NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import { adminDb, requireRole } from "../../../../lib/server-auth";
import { createRazorpayOrder, razorpayCredentials } from "../../../../lib/razorpay";

export const runtime = "nodejs";

export async function GET(req: Request) {
  try {
    if (req.headers.get("authorization")) {
      const { db } = await requireRole(req, ["owner", "manager", "waiter"]);
      const date = new URL(req.url).searchParams.get("date");
      let query = db.from("restaurant_reservations").select("*").order("reservation_date").order("reservation_time").limit(200);
      if (date) query = query.eq("reservation_date", date);
      const { data, error } = await query;
      if (error) throw error;
      return NextResponse.json({ reservations: data });
    }
    const db = adminDb();
    const { data, error } = await db.from("reservation_options").select("id,option_type,label,sort_order").eq("is_active", true).order("sort_order").order("label");
    if (error) throw error;
    return NextResponse.json({ options: data || [] });
  } catch (error: any) {
    return NextResponse.json({ error: error.message || "Could not load reservations or booking options." }, { status: 401 });
  }
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const name = String(body.customer_name || "").trim().slice(0, 100);
    const mobile = String(body.customer_mobile || "").replace(/\D/g, "");
    const email = String(body.customer_email || "").trim().slice(0, 160);
    const date = String(body.reservation_date || "");
    const time = String(body.reservation_time || "");
    const partySize = Number(body.party_size);
    const occasion = String(body.occasion || "");
    const seatingPreference = String(body.seating_preference || "");
    const notes = String(body.notes || "").trim().slice(0, 500);

    if (!name || !/^[0-9]{10}$/.test(mobile) || !/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(date) || !/^[0-9]{2}:[0-9]{2}$/.test(time) || !Number.isInteger(partySize) || partySize < 1 || partySize > 30) {
      return NextResponse.json({ error: "Please enter a valid name, 10-digit mobile number, future date, time and guest count." }, { status: 400 });
    }
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return NextResponse.json({ error: "Please enter a valid email address." }, { status: 400 });
    }

    const db = adminDb();
    const [{ data: activeOptions, error: optionsError }, { data: config }, { data: paymentSettings, error: paymentSettingsError }, { data: restaurant }] = await Promise.all([
      db.from("reservation_options").select("option_type,label").eq("is_active", true),
      db.from("restaurant_settings").select("reservation_enabled").eq("id", 1).maybeSingle(),
      db.from("reservation_payment_settings").select("booking_fee,payment_mode,custom_amount").eq("id", 1).maybeSingle(),
      db.from("restaurant_settings").select("restaurant_name").eq("id", 1).maybeSingle()
    ]);
    if (optionsError) throw optionsError;
    if (paymentSettingsError) throw paymentSettingsError;
    const occasions = (activeOptions || []).filter((item: any) => item.option_type === "occasion").map((item: any) => item.label);
    const seating = (activeOptions || []).filter((item: any) => item.option_type === "seating").map((item: any) => item.label);
    if ((occasions.length > 0 && !occasions.includes(occasion)) || (seating.length > 0 && !seating.includes(seatingPreference)) || (occasions.length === 0 && occasion) || (seating.length === 0 && seatingPreference)) {
      return NextResponse.json({ error: "One of the selected booking options is no longer available. Please refresh and choose again." }, { status: 400 });
    }
    if (config?.reservation_enabled === false) {
      return NextResponse.json({ error: "Reservations are temporarily closed. Please contact the restaurant." }, { status: 403 });
    }
    const reservationDate = new Date(`${date}T${time}:00+05:30`);
    if (Number.isNaN(reservationDate.getTime()) || reservationDate.getTime() < Date.now() - 60000) {
      return NextResponse.json({ error: "Please choose a future reservation date and time." }, { status: 400 });
    }

    const bookingFee = Math.max(0, Number(paymentSettings?.booking_fee || 0));
    const customAmount = Math.max(0, Number(paymentSettings?.custom_amount || 0));
    const mode = paymentSettings?.payment_mode || "none";
    let advanceAmount = 0;
    if (mode === "half") advanceAmount = bookingFee * 0.5;
    else if (mode === "full") advanceAmount = bookingFee;
    else if (mode === "fixed") advanceAmount = customAmount;
    else if (mode === "per_person") advanceAmount = customAmount * partySize;
    advanceAmount = Math.round(advanceAmount * 100) / 100;
    if (!Number.isFinite(advanceAmount) || advanceAmount < 0 || advanceAmount > 10000000 || (advanceAmount > 0 && advanceAmount < 1)) {
      return NextResponse.json({ error: "The booking advance must be zero or at least ₹1. Please contact the restaurant." }, { status: 400 });
    }

    const reservationId = randomUUID();
    let razorpayOrder: { id: string; amount: number; currency: string } | null = null;
    let keyId = "";
    if (advanceAmount > 0) {
      razorpayOrder = await createRazorpayOrder(Math.round(advanceAmount * 100), `res-${reservationId.slice(0, 28)}`);
      keyId = razorpayCredentials().keyId;
    }

    const { data: reservation, error } = await db.from("restaurant_reservations").insert({
      id: reservationId,
      customer_name: name,
      customer_mobile: mobile,
      customer_email: email,
      reservation_date: date,
      reservation_time: time,
      party_size: partySize,
      occasion: occasion || "Not selected",
      seating_preference: seatingPreference || "Not selected",
      notes,
      booking_fee_amount: bookingFee,
      advance_amount: advanceAmount,
      payment_status: advanceAmount > 0 ? "pending" : "not_required",
      razorpay_order_id: razorpayOrder?.id || null
    }).select("id,status,reservation_date,reservation_time,party_size,occasion,seating_preference,advance_amount,payment_status").single();
    if (error) throw error;

    return NextResponse.json({
      reservation,
      payment: razorpayOrder ? {
        key_id: keyId,
        order_id: razorpayOrder.id,
        amount: razorpayOrder.amount,
        currency: razorpayOrder.currency,
        restaurant_name: restaurant?.restaurant_name || "Restaurant"
      } : null,
      message: advanceAmount > 0 ? "Complete the secure advance payment to submit your reservation request." : "Reservation request received. The restaurant will confirm it shortly."
    }, { status: 201 });
  } catch (error: any) {
    console.error("[RESERVATION CREATE]", error);
    return NextResponse.json({ error: error.message || "Reservation failed." }, { status: 500 });
  }
}

export async function PATCH(req: Request) {
  try {
    const { db } = await requireRole(req, ["owner", "manager", "waiter"]);
    const body = await req.json();
    if (!["pending", "confirmed", "seated", "completed", "cancelled", "no_show"].includes(body.status)) {
      return NextResponse.json({ error: "Invalid status." }, { status: 400 });
    }
    const { data, error } = await db.from("restaurant_reservations").update({
      status: body.status,
      table_number: body.table_number || null,
      updated_at: new Date().toISOString()
    }).eq("id", body.id).select().single();
    if (error) throw error;
    return NextResponse.json({ reservation: data });
  } catch (error: any) {
    return NextResponse.json({ error: error.message || "Could not update reservation." }, { status: 401 });
  }
}
