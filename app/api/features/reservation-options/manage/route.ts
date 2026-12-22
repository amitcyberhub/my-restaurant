import { NextResponse } from "next/server";
import { requireRole } from "../../../../../lib/server-auth";
export const runtime = "nodejs";
export async function GET(req: Request) {
  try { const { db } = await requireRole(req,["owner"]); const {data,error}=await db.from("reservation_options").select("id,option_type,label,is_active,sort_order").order("option_type").order("sort_order").order("label"); if(error)throw error; return NextResponse.json({options:data||[]}); }
  catch(e:any){return NextResponse.json({error:e.message||"Access denied."},{status:401});}
}
export async function PATCH(req: Request) {
  try {
    const { db } = await requireRole(req,["owner"]); const b=await req.json();
    const type=String(b.option_type||""); const label=String(b.label||"").trim().replace(/\s+/g," ").slice(0,60); const active=b.is_active; const sort=Number.isInteger(b.sort_order)?b.sort_order:0;
    if(!["occasion","seating"].includes(type)||label.length<2||typeof active!=="boolean")return NextResponse.json({error:"Enter a valid option type, label and status."},{status:400});
    if(b.id){const {data:current}=await db.from("reservation_options").select("id,is_active").eq("id",b.id).eq("option_type",type).maybeSingle();if(!current)return NextResponse.json({error:"Option not found."},{status:404});const {data,error}=await db.from("reservation_options").update({label,is_active:active,sort_order:sort,updated_at:new Date().toISOString()}).eq("id",b.id).eq("option_type",type).select().single();if(error)throw error;return NextResponse.json({option:data});}
    const {data,error}=await db.from("reservation_options").upsert({option_type:type,label,is_active:active,sort_order:sort},{onConflict:"option_type,label"}).select().single();if(error)throw error;return NextResponse.json({option:data});
  } catch(e:any){return NextResponse.json({error:e.message||"Could not save option."},{status:400});}
}
