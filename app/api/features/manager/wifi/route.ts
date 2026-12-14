import { NextResponse } from "next/server";
import { requireRole } from "../../../../../lib/server-auth";
export async function GET(req: Request) {
  try { const { db } = await requireRole(req, ["owner"]); const { data, error } = await db.from("restaurant_settings").select("wifi_enabled,wifi_ssid,wifi_password").eq("id",1).single(); if(error) throw error; return NextResponse.json({ settings:data }); }
  catch(e:any){ return NextResponse.json({error:e.message||"Access denied."},{status:401}); }
}
export async function PATCH(req: Request) {
  try { const { db } = await requireRole(req, ["owner"]); const b=await req.json(); const wifi_enabled=!!b.wifi_enabled; const wifi_ssid=String(b.wifi_ssid||"").trim().slice(0,64); const wifi_password=String(b.wifi_password||"").trim().slice(0,128); if(wifi_enabled && (!wifi_ssid || !wifi_password)) return NextResponse.json({error:"Enter both Wi-Fi network name and password, or turn Wi-Fi sharing off."},{status:400}); const {error}=await db.from("restaurant_settings").update({wifi_enabled,wifi_ssid,wifi_password}).eq("id",1); if(error) throw error; return NextResponse.json({ok:true}); }
  catch(e:any){ return NextResponse.json({error:e.message||"Wi-Fi settings update failed."},{status:401}); }
}
