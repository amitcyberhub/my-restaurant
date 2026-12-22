import { NextResponse } from "next/server";
import { errorResponse, logActivity, requireRole } from "../../../../lib/server-auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    const { db } = await requireRole(req, ["owner"]);
    const url = new URL(req.url);
    const month = /^\d{4}-\d{2}$/.test(url.searchParams.get("month") || "")
      ? url.searchParams.get("month")! : new Date().toISOString().slice(0, 7);
    const from = `${month}-01`;
    const to = new Date(Date.UTC(Number(month.slice(0,4)), Number(month.slice(5,7)), 0)).toISOString().slice(0,10);
    const [staff, shifts, payroll, attendance, activities] = await Promise.all([
      db.from("profiles").select("id,staff_code,full_name,role,is_active").neq("role","owner").order("full_name"),
      db.from("staff_shifts").select("*").gte("shift_date",from).lte("shift_date",to).order("shift_date").order("start_time"),
      db.from("staff_payroll").select("*").gte("period_start",from).lte("period_start",to).order("created_at",{ascending:false}),
      db.from("staff_attendance").select("*").gte("attendance_date",from).lte("attendance_date",to).order("attendance_date"),
      db.from("staff_activity").select("id,user_id,action,created_at").gte("created_at",`${from}T00:00:00+05:30`).lte("created_at",`${to}T23:59:59+05:30`)
    ]);
    for (const x of [staff,shifts,payroll,attendance,activities]) if (x.error) throw x.error;
    return NextResponse.json({ staff:staff.data||[], shifts:shifts.data||[], payroll:payroll.data||[], attendance:attendance.data||[], activities:activities.data||[], month }, {headers:{"Cache-Control":"no-store"}});
  } catch(e) { return errorResponse(e,"Could not load workforce records."); }
}

export async function POST(req: Request) {
  try {
    const { db, user } = await requireRole(req, ["owner"]);
    const b = await req.json();
    if (b.action === "create_shift") {
      if (!b.staff_id || !b.shift_date || !b.start_time || !b.end_time) return NextResponse.json({error:"Staff, date, start time and end time are required."},{status:400});
      const {data,error}=await db.from("staff_shifts").insert({staff_id:b.staff_id,shift_date:b.shift_date,start_time:b.start_time,end_time:b.end_time,break_minutes:Math.max(0,Math.min(600,Number(b.break_minutes)||0)),role_note:String(b.role_note||"").slice(0,160),created_by:user.id}).select().single();
      if(error) throw error;
      await logActivity(db,{user_id:user.id,action:"shift_created",target_user_id:b.staff_id,details:{shift_date:b.shift_date}});
      return NextResponse.json({shift:data},{status:201});
    }
    if (b.action === "create_payroll") {
      if (!b.staff_id || !["monthly","daily"].includes(b.pay_type) || !b.period_start || !b.period_end) return NextResponse.json({error:"Complete all payroll fields."},{status:400});
      const amount=Number(b.amount), days=Number(b.days_worked)||0;
      if(!Number.isFinite(amount)||amount<0||!Number.isFinite(days)||days<0) return NextResponse.json({error:"Enter valid non-negative amount and days."},{status:400});
      const {data,error}=await db.from("staff_payroll").insert({staff_id:b.staff_id,pay_type:b.pay_type,period_start:b.period_start,period_end:b.period_end,amount,days_worked:days,note:String(b.note||"").slice(0,300),created_by:user.id}).select().single();
      if(error) throw error;
      await logActivity(db,{user_id:user.id,action:"payroll_created",target_user_id:b.staff_id,details:{pay_type:b.pay_type,amount}});
      return NextResponse.json({payroll:data},{status:201});
    }
    return NextResponse.json({error:"Unknown action."},{status:400});
  } catch(e) { return errorResponse(e,"Could not save workforce record."); }
}

export async function PATCH(req: Request) {
  try {
    const { db, user } = await requireRole(req, ["owner"]);
    const b=await req.json();
    if(!b.id || !["paid","pending"].includes(b.status)) return NextResponse.json({error:"Payroll record and valid status are required."},{status:400});
    const {data,error}=await db.from("staff_payroll").update({status:b.status,paid_at:b.status==="paid"?new Date().toISOString():null,updated_at:new Date().toISOString()}).eq("id",b.id).select().single();
    if(error) throw error;
    await logActivity(db,{user_id:user.id,target_user_id:data.staff_id,action:b.status==="paid"?"payroll_paid":"payroll_reopened",details:{payroll_id:b.id}});
    return NextResponse.json({payroll:data});
  } catch(e) { return errorResponse(e,"Could not update payroll status."); }
}
