import {NextResponse} from "next/server";
import {createClient} from "@supabase/supabase-js";
const admin=()=>createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!,process.env.SUPABASE_SERVICE_ROLE_KEY!);
export async function POST(req:Request){
 try{
  const body=await req.json();const table=Number(body.table_number);
  if(!Number.isInteger(table)||table<1||!Array.isArray(body.items)||!body.items.length) return NextResponse.json({error:"Invalid table or items"},{status:400});
  const db=admin();const ids=body.items.map((x:any)=>x.menu_item_id);
  if(body.items.some((x:any)=>!Number.isInteger(x.quantity)||x.quantity<1))return NextResponse.json({error:"Invalid quantity"},{status:400});
  const {data:menu,error:me}=await db.from("menu_items").select("id,price").in("id",ids).eq("is_available",true);
  if(me||!menu||menu.length!==new Set(ids).size)return NextResponse.json({error:"Menu item unavailable"},{status:400});
  const prices=new Map(menu.map((x:any)=>[x.id,Number(x.price)]));
  const total=body.items.reduce((s:number,x:any)=>s+(prices.get(x.menu_item_id)||0)*x.quantity,0);
  const {data:order,error}=await db.from("orders").insert({table_number:table,total,status:"new"}).select("id").single();
  if(error)throw error;
  const rows=body.items.map((x:any)=>({order_id:order.id,menu_item_id:x.menu_item_id,quantity:x.quantity,unit_price:prices.get(x.menu_item_id)}));
  const {error:ie}=await db.from("order_items").insert(rows);if(ie)throw ie;
  return NextResponse.json({order_id:order.id,total});
 }catch(e:any){return NextResponse.json({error:e.message||"Server error"},{status:500});}
}