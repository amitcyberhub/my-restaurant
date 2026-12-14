import { NextResponse } from "next/server";
import { requireRole } from "../../../../../lib/server-auth";
export async function GET(req: Request) {
  try {
    const { db } = await requireRole(req,["owner","manager"]);
    const url = new URL(req.url); const days = Math.min(365,Math.max(1,Number(url.searchParams.get("days")||30)));
    const since = new Date(Date.now()-days*86400000).toISOString();
    const [{data:orders,error:oe},{data:reviews,error:re},{data:events,error:ve}] = await Promise.all([
      db.from("orders").select("id,status,total,payment_status,payment_method,created_at").gte("created_at",since),
      db.from("restaurant_reviews").select("food_quality,food_taste,service_rating,value_rating"),
      db.from("restaurant_order_events").select("staff_role,action,created_at").gte("created_at",since)
    ]);
    if(oe) throw oe; if(re) throw re; if(ve) throw ve;
    const paid=(orders||[]).filter(o=>o.payment_status==="paid");
    const avg=(k:string)=>{const a=(reviews||[]).map((r:any)=>Number(r[k]));return a.length?Number((a.reduce((x,y)=>x+y,0)/a.length).toFixed(2)):0};
    return NextResponse.json({days,orders:orders?.length||0,paid_orders:paid.length,revenue:paid.reduce((s,o)=>s+Number(o.total),0),cash:paid.filter(o=>o.payment_method==="cash").reduce((s,o)=>s+Number(o.total),0),online:paid.filter(o=>o.payment_method!=="cash").reduce((s,o)=>s+Number(o.total),0),pending:(orders||[]).filter(o=>o.payment_status==="pending").length,delivered:(orders||[]).filter(o=>o.status==="delivered").length,ratings:{food_quality:avg("food_quality"),food_taste:avg("food_taste"),service:avg("service_rating"),value:avg("value_rating")},staff_activity:(events||[]).reduce((acc:any,e:any)=>{const key=`${e.staff_role}:${e.action}`;acc[key]=(acc[key]||0)+1;return acc;},{})});
  } catch(e:any){return NextResponse.json({error:e.message||"Report access denied."},{status:401});}
}
