"use client";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { api, useSession } from "../../lib/client-api";

type Staff={id:string;staff_code:string|null;full_name:string|null;role:string;is_active:boolean};
type Shift={id:string;staff_id:string;shift_date:string;start_time:string;end_time:string;break_minutes:number;role_note:string|null;status:string};
type Payroll={id:string;staff_id:string;pay_type:"monthly"|"daily";period_start:string;period_end:string;amount:number;days_worked:number;note:string|null;status:"pending"|"paid";paid_at:string|null};
type Attendance={id:string;staff_id:string;attendance_date:string;check_in:string;check_out:string|null};
type Activity={id:string;user_id:string|null;action:string;created_at:string};
type Data={staff:Staff[];shifts:Shift[];payroll:Payroll[];attendance:Attendance[];activities:Activity[];month:string};
const money=(n:number)=>`₹${Number(n||0).toLocaleString("en-IN",{maximumFractionDigits:2})}`;
const today=()=>new Date().toLocaleDateString("en-CA",{timeZone:"Asia/Kolkata"});
export default function WorkforcePage(){
 const {me,checking}=useSession(["owner"],"/login");
 const [month,setMonth]=useState(today().slice(0,7));
 const [data,setData]=useState<Data|null>(null);
 const [tab,setTab]=useState<"payroll"|"shifts"|"performance">("payroll");
 const [msg,setMsg]=useState(""); const [error,setError]=useState(""); const [busy,setBusy]=useState(false);
 const [staffId,setStaffId]=useState(""); const [payType,setPayType]=useState<"monthly"|"daily">("monthly");
 const [start,setStart]=useState(today().slice(0,8)+"01"); const [end,setEnd]=useState(today());
 const [amount,setAmount]=useState(""); const [days,setDays]=useState(""); const [note,setNote]=useState("");
 const [shiftDate,setShiftDate]=useState(today()); const [shiftStart,setShiftStart]=useState("09:00"); const [shiftEnd,setShiftEnd]=useState("17:00"); const [breakMins,setBreakMins]=useState("30"); const [shiftNote,setShiftNote]=useState("");
 const load=useCallback(async()=>{setError("");try{const d=await api<Data>(`/api/admin/workforce?month=${month}`);setData(d);if(!staffId&&d.staff[0])setStaffId(d.staff[0].id);}catch(e:any){setError(e.message||"Could not load data.");}},[month,staffId]);
 useEffect(()=>{if(me)void load();},[me,load]);
 async function save(body:any){setBusy(true);setError("");setMsg("");try{await api("/api/admin/workforce",{json:body});setMsg("Saved successfully.");await load();}catch(e:any){setError(e.message||"Save failed.");}finally{setBusy(false);}}
 async function markPaid(p:Payroll){setBusy(true);setError("");try{await api("/api/admin/workforce",{method:"PATCH",json:{id:p.id,status:p.status==="paid"?"pending":"paid"}});setMsg("Payroll status updated.");await load();}catch(e:any){setError(e.message||"Update failed.");}finally{setBusy(false);}}
 const names=useMemo(()=>new Map((data?.staff||[]).map(s=>[s.id,s.full_name||s.staff_code||"Staff"])),[data]);
 const totalPayroll=(data?.payroll||[]).reduce((n,p)=>n+Number(p.amount),0);
 const paid=(data?.payroll||[]).filter(p=>p.status==="paid").reduce((n,p)=>n+Number(p.amount),0);
 const attendanceDays=(data?.attendance||[]).length;
 if(checking||!me)return <main className="page"><div className="panel">Checking Owner access…</div></main>;
 return <main className="page stack">
  <header className="page-head"><div><p className="eyebrow">OWNER CONTROL · TEAM OPERATIONS</p><h1>Workforce Management</h1><p className="muted">Shifts, monthly and daily payroll, attendance and staff performance.</p></div><Link className="btn-outline" href="/operations">← Owner Dashboard</Link></header>
  <section className="stats-grid">
   <div className="stat"><span>Team Members</span><b>{data?.staff.length??"—"}</b></div>
   <div className="stat"><span>Attendance Records</span><b>{attendanceDays}</b></div>
   <div className="stat"><span>Payroll Total</span><b>{money(totalPayroll)}</b></div>
   <div className="stat"><span>Paid Amount</span><b>{money(paid)}</b></div>
  </section>
  <section className="panel2">
   <div className="row-between" style={{flexWrap:"wrap",gap:12}}><div><h2>Workforce Overview</h2><p className="muted fine">Select a month to view records. Payroll entries are manually approved by the owner.</p></div><input aria-label="Report month" type="month" value={month} onChange={e=>{setMonth(e.target.value);setStart(e.target.value+"-01");}} style={{maxWidth:190}}/></div>
   <div className="tabs"><button className={tab==="payroll"?"active":""} onClick={()=>setTab("payroll")}>💰 Payroll</button><button className={tab==="shifts"?"active":""} onClick={()=>setTab("shifts")}>🗓 Shift Scheduling</button><button className={tab==="performance"?"active":""} onClick={()=>setTab("performance")}>📊 Performance</button></div>
   {msg&&<p className="notice">{msg}</p>}{error&&<p className="notice error">{error}</p>}
   {tab==="payroll"&&<div className="admin-grid">
    <div className="panel"><h2>Create Payroll Record</h2><p className="muted">Monthly fixed salary or daily-wage payment entry.</p>
     <label>Staff Member</label><select value={staffId} onChange={e=>setStaffId(e.target.value)}><option value="">Select staff</option>{(data?.staff||[]).map(s=><option key={s.id} value={s.id}>{s.full_name} · {s.staff_code||s.role}</option>)}</select>
     <label>Salary Type</label><select value={payType} onChange={e=>setPayType(e.target.value as any)}><option value="monthly">Monthly Fixed Salary</option><option value="daily">Daily Wages</option></select>
     <label>Period Start</label><input type="date" value={start} onChange={e=>setStart(e.target.value)}/>
     <label>Period End</label><input type="date" value={end} onChange={e=>setEnd(e.target.value)}/>
     {payType==="daily"&&<><label>Days Worked</label><input type="number" min="0" step="0.5" value={days} onChange={e=>setDays(e.target.value)} placeholder="e.g. 22"/></>}
     <label>{payType==="monthly"?"Monthly Salary Amount (₹)":"Total Daily-Wage Amount (₹)"}</label><input type="number" min="0" step="0.01" value={amount} onChange={e=>setAmount(e.target.value)} placeholder="Enter amount"/>
     <label>Note (optional)</label><input value={note} onChange={e=>setNote(e.target.value)} placeholder="Bonus, advance, deductions context…"/>
     <button className="btn" disabled={busy||!staffId||!amount||!start||!end} onClick={()=>void save({action:"create_payroll",staff_id:staffId,pay_type:payType,period_start:start,period_end:end,amount:Number(amount),days_worked:Number(days||0),note})}>{busy?"Saving…":"Save Payroll Record"}</button>
    </div>
    <div className="panel"><h2>Payroll Register</h2><p className="muted">Owner must mark a record as paid after the actual payment is made.</p>{!data?.payroll.length?<p className="empty">No payroll records for this month.</p>:data.payroll.map(p=><article key={p.id} className="order-card" style={{margin:"10px 0"}}><div className="row-between"><b>{names.get(p.staff_id)||"Staff"}</b><span className="status">{p.status}</span></div><p className="muted">{p.pay_type==="monthly"?"Monthly fixed":"Daily wages"} · {p.period_start} to {p.period_end}</p><h2>{money(Number(p.amount))}</h2>{p.pay_type==="daily"&&<small>{p.days_worked} days worked</small>}{p.note&&<p className="muted">{p.note}</p>}<button className="btn" disabled={busy} onClick={()=>void markPaid(p)}>{p.status==="paid"?"Reopen as Pending":"Mark as Paid"}</button></article>)}</div>
   </div>}
   {tab==="shifts"&&<div className="admin-grid">
    <div className="panel"><h2>Schedule a Shift</h2><label>Staff Member</label><select value={staffId} onChange={e=>setStaffId(e.target.value)}><option value="">Select staff</option>{(data?.staff||[]).map(s=><option key={s.id} value={s.id}>{s.full_name} · {s.staff_code||s.role}</option>)}</select><label>Shift Date</label><input type="date" value={shiftDate} onChange={e=>setShiftDate(e.target.value)}/><label>Start Time</label><input type="time" value={shiftStart} onChange={e=>setShiftStart(e.target.value)}/><label>End Time</label><input type="time" value={shiftEnd} onChange={e=>setShiftEnd(e.target.value)}/><label>Break (minutes)</label><input type="number" min="0" max="600" value={breakMins} onChange={e=>setBreakMins(e.target.value)}/><label>Duty / Notes</label><input value={shiftNote} onChange={e=>setShiftNote(e.target.value)} placeholder="Kitchen evening shift…"/><button className="btn" disabled={busy||!staffId} onClick={()=>void save({action:"create_shift",staff_id:staffId,shift_date:shiftDate,start_time:shiftStart,end_time:shiftEnd,break_minutes:Number(breakMins),role_note:shiftNote})}>Add Shift</button></div>
    <div className="panel"><h2>Monthly Shift Roster</h2>{!data?.shifts.length?<p className="empty">No shifts scheduled for this month.</p>:data.shifts.map(s=><div className="cart-row" key={s.id}><div><b>{names.get(s.staff_id)||"Staff"}</b><p className="muted">{s.shift_date} · {s.start_time.slice(0,5)}–{s.end_time.slice(0,5)}</p>{s.role_note&&<small>{s.role_note}</small>}</div><span className="status">{s.status}</span></div>)}</div>
   </div>}
   {tab==="performance"&&<div className="panel"><h2>Staff Performance Summary</h2><p className="muted">A factual operational snapshot from attendance records and logged actions. It is not an automated employee rating.</p><div style={{overflowX:"auto"}}><table style={{width:"100%",borderCollapse:"collapse",fontSize:13}}><thead><tr><th align="left">Staff</th><th>Attendance Days</th><th>Completed Check-outs</th><th>Logged Actions</th><th>Scheduled Shifts</th></tr></thead><tbody>{(data?.staff||[]).map(s=>{const att=data!.attendance.filter(a=>a.staff_id===s.id);const acts=data!.activities.filter(a=>a.user_id===s.id);const shifts=data!.shifts.filter(x=>x.staff_id===s.id);return <tr key={s.id} style={{borderTop:"1px solid var(--line)"}}><td style={{padding:"12px 4px"}}><b>{s.full_name}</b><br/><small className="muted">{s.staff_code} · {s.role}</small></td><td align="center">{att.length}</td><td align="center">{att.filter(a=>a.check_out).length}</td><td align="center">{acts.length}</td><td align="center">{shifts.length}</td></tr>})}</tbody></table></div></div>}
  </section>
 </main>;
}
