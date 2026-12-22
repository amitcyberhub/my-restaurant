 "use client";
import { useEffect, useState } from "react";
import { supabase } from "../../lib/supabase";

type Item = {id:string; name:string; description:string|null; price:number};
export default function Menu({searchParams}: {searchParams?:{table?:string}}) {
  const [items,setItems]=useState<Item[]>([]);
  const [table,setTable]=useState("1");
  const [message,setMessage]=useState("");
  const [qty,setQty]=useState<Record<string,number>>({});
  useEffect(()=>{const t=new URLSearchParams(window.location.search).get("table");if(t)setTable(t);
    supabase.from("menu_items").select("id,name,description,price").eq("is_available",true).order("name")
      .then(({data,error})=>{if(error)setMessage(error.message);else setItems(data||[]);});
  },[]);
  async function placeOrder(){
    const lines=items.filter(i=>(qty[i.id]||0)>0).map(i=>({menu_item_id:i.id,quantity:qty[i.id]}));
    if(!lines.length){setMessage("Please select at least one item.");return;}
    const r=await fetch("/api/orders",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({table_number:Number(table),items:lines})});
    const j=await r.json();setMessage(r.ok?`Order placed: ${j.order_id}`:(j.error||"Could not place order"));
  }
  return <main><h1>My Restaurant Menu</h1><label>Table number</label><input value={table} onChange={e=>setTable(e.target.value)} />
    {items.length===0&&<p className="muted">No menu items found yet. Admin must add items in Supabase.</p>}
    <section className="grid">{items.map(i=><div className="card" key={i.id}><h3>{i.name}</h3><p className="muted">{i.description}</p><b>₹{i.price}</b><input type="number" min="0" value={qty[i.id]||0} onChange={e=>setQty({...qty,[i.id]:Math.max(0,Number(e.target.value))})}/></div>)}</section>
    <button onClick={placeOrder}>Place order</button><p>{message}</p></main>;
}