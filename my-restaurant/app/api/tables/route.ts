import {NextResponse} from "next/server";
import {randomBytes} from "crypto";
import {createClient} from "@supabase/supabase-js";
export async function POST(req:Request){
 try{const {table_number,label}=await req.json();if(!Number.isInteger(table_number)||table_number<1)return NextResponse.json({error:"Invalid table number"},{status:400});
 const db=createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!,process.env.SUPABASE_SERVICE_ROLE_KEY!);
 const token=randomBytes(24).toString("hex");
 const {data,error}=await db.from("restaurant_tables").insert({table_number,label:label||`Table ${table_number}`,token,is_active:true}).select("id,table_number,token").single();
 if(error)throw error;return NextResponse.json(data);
 }catch(e:any){return NextResponse.json({error:e.message},{status:500});}
}