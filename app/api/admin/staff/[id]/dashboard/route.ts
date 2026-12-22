import { NextResponse } from "next/server";
import { errorResponse, HttpError, requireRole } from "../../../../../../lib/server-auth";
import { isUuid } from "../../../../../../lib/validation";
import { formatLocal } from "../../../../../../lib/dates";
export async function GET(req:Request,{params}:{params:Promise<{id:string}>}){
 try{
  const {user,db}=await requireRole(req,["owner"]);const {id}=await params;if(!isUuid(id))throw new HttpError(400,"Invalid staff ID.");
  const {data:staff,error}=await db.from("profiles").select("id,full_name,email,role,custom_role_id,is_active,staff_code").eq("id",id).single();if(error||!staff||staff.role==="owner")throw new HttpError(404,"Staff account not found.");
  let customRole=null;if(staff.custom_role_id){const {data}=await db.from("custom_staff_roles").select("name,base_role,permissions,is_active").eq("id",staff.custom_role_id).maybeSingle();customRole=data;}
  const {data:activity,error:ae}=await db.from("staff_activity").select("id,action,order_id,details,created_at").eq("user_id",id).order("created_at",{ascending:false}).limit(50);if(ae)throw ae;
  const {error:auditError}=await db.from("owner_staff_dashboard_audit").insert({owner_id:user.id,staff_id:id,action:"dashboard_viewed",details:{read_only:true}});if(auditError)throw auditError;
  return NextResponse.json({staff,custom_role:customRole,activity:(activity||[]).map((a:any)=>({...a,when:formatLocal(a.created_at)})),read_only:true},{headers:{"Cache-Control":"no-store"}});
 }catch(e){return errorResponse(e,"Could not open staff dashboard.");}
}
