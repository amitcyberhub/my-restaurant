import {NextResponse} from "next/server";
import {createClient} from "@supabase/supabase-js";
export async function PATCH(req:Request,{params}:{params:Promise<{id:string}>}){
 try{const {id}=await params;const {status}=await req.json();if(!["new","preparing","ready","delivered","cancelled"].includes(status))return NextResponse.json({error:"Invalid status"},{status:400});
 const db=createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!,process.env.SUPABASE_SERVICE_ROLE_KEY!);
 const {error}=await db.from("orders").update({status}).eq("id",id);if(error)throw error;return NextResponse.json({ok:true});
 }catch(e:any){return NextResponse.json({error:e.message},{status:500});}
}