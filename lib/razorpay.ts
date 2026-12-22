import { createHmac, timingSafeEqual } from "node:crypto";

const keyId = process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID;
const keySecret = process.env.RAZORPAY_KEY_SECRET;
export function razorpayCredentials() {
  if (!keyId || !keySecret || keyId.includes("REPLACE_WITH")) throw new Error("Razorpay test keys are not configured. Add them to .env.local.");
  return { keyId, keySecret };
}
export async function createRazorpayOrder(amountPaise: number, receipt: string) {
  const { keyId, keySecret } = razorpayCredentials();
  const auth = Buffer.from(`${keyId}:${keySecret}`).toString("base64");
  const response = await fetch("https://api.razorpay.com/v1/orders", {
    method: "POST", headers: { Authorization: `Basic ${auth}`, "Content-Type": "application/json" },
    body: JSON.stringify({ amount: amountPaise, currency: "INR", receipt }), cache: "no-store"
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error?.description || "Could not create Razorpay order.");
  return data as { id: string; amount: number; currency: string; status: string };
}
export function verifyCheckoutSignature(orderId: string, paymentId: string, signature: string) {
  const { keySecret } = razorpayCredentials();
  const expected = createHmac("sha256", keySecret).update(`${orderId}|${paymentId}`).digest("hex");
  const a = Buffer.from(expected, "hex"), b = Buffer.from(signature || "", "hex");
  return a.length === b.length && timingSafeEqual(a, b);
}
export function verifyWebhookSignature(rawBody: string, signature: string) {
  const secret = process.env.RAZORPAY_WEBHOOK_SECRET;
  if (!secret) throw new Error("RAZORPAY_WEBHOOK_SECRET is not configured.");
  const expected = createHmac("sha256", secret).update(rawBody).digest("hex");
  const a = Buffer.from(expected, "hex"), b = Buffer.from(signature || "", "hex");
  return a.length === b.length && timingSafeEqual(a, b);
}
export async function fetchRazorpayPayment(paymentId: string) {
  const { keyId, keySecret } = razorpayCredentials();
  const auth = Buffer.from(`${keyId}:${keySecret}`).toString("base64");
  const response = await fetch(`https://api.razorpay.com/v1/payments/${encodeURIComponent(paymentId)}`, { headers: { Authorization: `Basic ${auth}` }, cache: "no-store" });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error?.description || "Unable to verify payment with Razorpay.");
  return data as { id: string; order_id: string; status: string; amount: number; currency: string };
}
