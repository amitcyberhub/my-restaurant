 "use client";
import {useEffect,useState} from "react";
import {supabase} from "../../lib/supabase";
export default function Staff(){
 const [orders,setOrders]=useState<any[]>([]);const [msg,setMsg]=useState("");
 async function load(){const {data,error}=await supabase.from("orders").select("id,table_number,status,total,created_at,order_items(quantity,menu_items(name))").order("created_at",{ascending:false}).limit(50);if(error)setMsg(error.message);else setOrders(data||[]);}
 useEffect(()=>{load();const c=supabase.channel("orders-live").on("postgres_changes",{event:"*",schema:"public",table:"orders"},load).subscribe();return()=>{supabase.removeChannel(c)};},[]);
 async function update(id:string,status:string){const r=await fetch(`/api/orders/${id}/status`,{method:"PATCH",headers:{"Content-Type":"application/json"},body:JSON.stringify({status})});const j=await r.json();if(!r.ok)setMsg(j.error||"Update failed");load();}
 return <main><h1>Staff / Kitchen Orders</h1><p className="muted">Live order queue. Secure staff sign-in and role checks must be enabled before production use.</p>{msg&&<p>{msg}</p>}
 <section className="grid">{orders.map(o=><div className="card" key={o.id}><h3>Table {o.table_number} · ₹{o.total}</h3><b>{o.status}</b><ul>{(o.order_items||[]).map((x:any,i:number)=><li key={i}>{x.quantity} × {x.menu_items?.name}</li>)}</ul><button onClick={()=>update(o.id,"preparing")}>Preparing</button> <button onClick={()=>update(o.id,"ready")}>Ready</button> <button onClick={()=>update(o.id,"delivered")}>Delivered</button></div>)}</section></main>;
}