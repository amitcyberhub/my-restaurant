import { NextResponse } from "next/server";
import { requireRole } from "../../../../../lib/server-auth";
export async function GET(req: Request) {
  try { const { db } = await requireRole(req, ["owner"]); const { data, error } = await db.from("restaurant_settings").select("id,restaurant_name,address,phone,google_review_url").eq("id",1).single(); if(error) throw error; return NextResponse.json({ settings:data }); }
  catch(e:any){ return NextResponse.json({error:e.message||"Access denied."},{status:401}); }
}
export async function PATCH(req: Request) {
  try {
    const { db } = await requireRole(req, ["owner"]);
    const b = await req.json();
    const restaurant_name = String(b.restaurant_name || "").trim().slice(0,120);
    const addressContact = String(b.address_contact || "").trim().slice(0,320);
    const google_review_url = String(b.google_review_url || "").trim().slice(0,1000);
    if (google_review_url && !/^https:\/\//i.test(google_review_url)) return NextResponse.json({error:"Google Review link must start with https://"},{status:400});
    const phoneMatch = addressContact.match(/(?:\+91[\s-]?)?[6-9]\d{9}/);
    const phone = phoneMatch ? phoneMatch[0].replace(/\D/g, "").slice(-10) : "";
    const address = phoneMatch ? addressContact.replace(phoneMatch[0], "").replace(/Mobile:?/ig, "").trim() : addressContact;
    if (!restaurant_name || !addressContact || !phone) return NextResponse.json({error:"Enter restaurant name and address with a valid 10-digit mobile number."},{status:400});
    const {error}=await db.from("restaurant_settings").upsert({id:1,restaurant_name,address,phone,google_review_url:google_review_url||null});
    if(error) throw error;
    return NextResponse.json({ok:true});
  } catch(e:any){ return NextResponse.json({error:e.message||"Settings update failed."},{status:401}); }
}
