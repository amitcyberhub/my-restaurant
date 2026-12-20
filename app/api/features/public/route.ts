import {NextResponse} from "next/server";
import {adminDb} from "../../../../lib/server-auth";
export async function GET(){
 try{
  const db=adminDb();
  const [{data:settings,error:se},{data:items,error:ie},{data:reviews,error:re},{data:offers,error:oe},{data:tables,error:te},{data:sales,error:saleError},{data:gallery,error:ge}]=await Promise.all([
   db.from("restaurant_settings").select("restaurant_name,address,phone,cover_image_url,instagram_url,instagram_reel_url,about_text,map_url,ordering_enabled,default_eta_minutes").eq("id",1).maybeSingle(),
   db.from("menu_items").select("id,name,description,category,price,image_url,food_type,is_available,stock_quantity,is_new,prep_minutes,smart_tags").eq("is_available",true).order("name"),
   db.from("restaurant_reviews").select("id,customer_name,food_quality,food_taste,service_rating,value_rating,comment,created_at").order("created_at",{ascending:false}).limit(12),
   db.from("restaurant_offers").select("code,title,description,discount_type,discount_value,min_order,max_discount,starts_at,ends_at").eq("is_active",true),
   db.from("restaurant_tables").select("table_number,occupancy_status,is_active").eq("is_active",true).order("table_number"),
   db.from("menu_item_sales_summary").select("menu_item_id,sold_quantity"),\n   db.from("restaurant_gallery").select("id,public_url,category,title,alt_text,display_order").eq("is_published",true).order("display_order").order("created_at",{ascending:false})
  ]);
  if(se||ie||re||oe||te) throw se||ie||re||oe||te;
  // Backward-compatible fallback until the additive performance migration is applied.
  let salesRows:any[] = sales || [];
  if(saleError){
   const {data:legacySales,error:legacySalesError}=await db.from("order_items").select("menu_item_id,quantity,orders!inner(payment_status)").eq("orders.payment_status","paid");
   if(legacySalesError) throw legacySalesError;
   salesRows=legacySales||[];
  }
  const now=Date.now();
  const liveOffers=(offers||[]).filter((o:any)=>(!o.starts_at||new Date(o.starts_at).getTime()<=now)&&(!o.ends_at||new Date(o.ends_at).getTime()>=now));
  const available=(items||[]).filter((x:any)=>x.stock_quantity===null||x.stock_quantity>0);
  const sold=new Map<string,number>();for(const line of salesRows||[])sold.set(line.menu_item_id,(sold.get(line.menu_item_id)||0)+Number(line.sold_quantity??line.quantity??0));
  const best=available.slice().sort((a:any,b:any)=>(sold.get(b.id)||0)-(sold.get(a.id)||0));
  if(ge) throw ge;\n  return NextResponse.json({settings,items:available,reviews:reviews||[],offers:liveOffers,tables:tables||[],gallery:gallery||[],best_sellers:best.slice(0,20),new_dishes:available.filter((x:any)=>x.is_new).slice(0,8)});
 } catch (e: any) {
  console.error("[PUBLIC API ERROR]", {
    message: e?.message,
    code: e?.code,
    details: e?.details,
    hint: e?.hint,
    stack: e?.stack,
  });

  return NextResponse.json(
    {
      error: e?.message || "Unable to load restaurant content.",
      code: e?.code || null,
      details: e?.details || null,
      hint: e?.hint || null,
    },
    { status: 500 }
  );
}
}
