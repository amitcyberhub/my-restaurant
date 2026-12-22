import { NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import { adminDb } from "../../../lib/server-auth";
import { createRazorpayOrder } from "../../../lib/razorpay";

export const runtime = "nodejs";

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const table = Number(body.table_number);
    const token = String(body.table_token || "");
    const method = String(body.payment_method || "razorpay");
    const customerName = String(body.customer_name || "").trim();
    const customerMobile = String(body.customer_mobile || "");
    const specialInstructions = String(body.special_instructions || "").trim().slice(0, 1000);

    if (!Number.isSafeInteger(table) || table < 1 || !token || !Array.isArray(body.items) || !body.items.length || body.items.length > 30)
      return NextResponse.json({ error: "Invalid table QR or order items." }, { status: 400 });
    if (!customerName || !/^[6-9]\d{9}$/.test(customerMobile))
      return NextResponse.json({ error: "Customer name and valid mobile are required." }, { status: 400 });
    if (!["razorpay", "cash"].includes(method))
      return NextResponse.json({ error: "Unsupported payment method." }, { status: 400 });
    if (body.items.some((x: any) => !x || typeof x.menu_item_id !== "string" || !Number.isInteger(x.quantity) || x.quantity < 1 || x.quantity > 50))
      return NextResponse.json({ error: "Invalid item quantity." }, { status: 400 });

    const db = adminDb();
    const [{ data: tableRow, error: tableError }, { data: settings }] = await Promise.all([
      db.from("restaurant_tables").select("id").eq("table_number", table).eq("token", token).eq("is_active", true).maybeSingle(),
      db.from("restaurant_settings").select("ordering_enabled,default_eta_minutes").eq("id", 1).maybeSingle(),
    ]);
    if (tableError || !tableRow)
      return NextResponse.json({ error: "Invalid or inactive table QR. Ordering is only available from an active restaurant table QR." }, { status: 403 });
    if (settings?.ordering_enabled === false)
      return NextResponse.json({ error: "Restaurant ordering is currently paused." }, { status: 403 });

    const ids = [...new Set(body.items.map((x: any) => x.menu_item_id))];
    if (ids.length !== body.items.length)
      return NextResponse.json({ error: "Duplicate menu lines are not allowed." }, { status: 400 });
    const { data: menu, error: menuError } = await db.from("menu_items").select("id,price,stock_quantity,prep_minutes").in("id", ids).eq("is_available", true);
    if (menuError || !menu || menu.length !== ids.length)
      return NextResponse.json({ error: "One or more dishes are unavailable." }, { status: 400 });

    const menuById = new Map(menu.map((item: any) => [item.id, item]));
    for (const line of body.items) { const row:any=menuById.get(line.menu_item_id); if(row.stock_quantity!==null && Number(row.stock_quantity)<line.quantity) return NextResponse.json({error:`Only ${row.stock_quantity} unit(s) of this dish are currently available.`},{status:409}); }
    const prices = new Map(menu.map((item: any) => [item.id, Number(item.price)]));
    const subtotal = body.items.reduce((sum: number, item: any) => sum + Number(prices.get(item.menu_item_id) || 0) * item.quantity, 0);
    let discount=0,couponCode=null;
    if(body.coupon_code){const code=String(body.coupon_code).trim().toUpperCase();if(!code)return NextResponse.json({error:"Enter a coupon code or clear the coupon field."},{status:400});const {data:offers}=await db.from("restaurant_offers").select("code,discount_type,discount_value,min_order,max_discount,usage_limit,usage_count,starts_at,ends_at").eq("is_active",true);const offer=(offers||[]).find((x:any)=>String(x.code||"").trim().toUpperCase()===code);const now=Date.now();if(!offer||(offer.starts_at&&new Date(offer.starts_at).getTime()>now)||(offer.ends_at&&new Date(offer.ends_at).getTime()<now)||(offer.usage_limit!==null&&Number(offer.usage_count)>=Number(offer.usage_limit))||subtotal<Number(offer.min_order||0))return NextResponse.json({error:"Coupon is invalid, not active, expired, usage limit reached, or minimum order not met. Your cart has not been cancelled; review the code and try again."},{status:400});discount=offer.discount_type==="percent"?subtotal*Number(offer.discount_value)/100:Number(offer.discount_value);if(offer.max_discount!==null)discount=Math.min(discount,Number(offer.max_discount));discount=Math.min(subtotal,Math.round(discount*100)/100);couponCode=String(offer.code).trim().toUpperCase();}
    const total = Math.max(0,subtotal-discount);
    if (!Number.isFinite(total) || total <= 0)
      return NextResponse.json({ error: "Invalid order total." }, { status: 400 });

    await db.from("customers").upsert({ full_name: customerName, mobile: customerMobile }, { onConflict: "mobile" });
    let razorpayOrder: any = null;
    if (method === "razorpay") razorpayOrder = await createRazorpayOrder(Math.round(total * 100), `MR-${randomUUID().slice(0, 8)}`);

    const eta = Math.max(Number(settings?.default_eta_minutes || 20), ...menu.map((item:any)=>Number(item.prep_minutes||0)));
    const { data: order, error: orderError } = await db.from("orders").insert({
      table_number: table, total, coupon_code:couponCode, discount_amount:discount, payment_method: method, customer_name: customerName, customer_mobile: customerMobile, special_instructions: specialInstructions,
      eta_minutes: eta, status: method === "cash" ? "awaiting_cash" : "pending_payment", payment_status: "pending",
      razorpay_order_id: razorpayOrder?.id || null,
    }).select("id").single();
    if (orderError) throw orderError;

    const orderLines = body.items.map((item: any) => ({
      order_id: order.id, menu_item_id: item.menu_item_id, quantity: item.quantity, unit_price: prices.get(item.menu_item_id), customizations: Array.isArray(item.customizations) ? item.customizations.slice(0,10).map((v:any)=>({name:String(v.name||"").slice(0,60),choice:String(v.choice||"").slice(0,80),price:Math.max(0,Number(v.price||0))})) : [],
    }));
    const { error: itemsError } = await db.from("order_items").insert(orderLines);
    if (itemsError) {
      await db.from("orders").delete().eq("id", order.id);
      throw itemsError;
    }

    await db.from("restaurant_tables").update({occupancy_status:"occupied"}).eq("id",tableRow.id);

    const response: any = { order_id: order.id, total, subtotal, discount, coupon_code:couponCode };
    if (razorpayOrder) {
      response.razorpay = {
        key_id: process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID, order_id: razorpayOrder.id,
        amount: razorpayOrder.amount, currency: razorpayOrder.currency, name: "MY RESTAURANT",
        description: `Table ${table} order`, prefill: { name: customerName, contact: customerMobile },
      };
    }
    return NextResponse.json(response);
  } catch (error: any) {
    return NextResponse.json({ error: error.message || "Server error" }, { status: 500 });
  }
}
