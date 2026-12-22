"use client";
import {useEffect} from "react";
import {supabase} from "../../lib/supabase";
export default function StaffRedirect(){useEffect(()=>{let alive=true;supabase.auth.getSession().then(async({data})=>{if(!alive)return;if(!data.session){location.replace("/login");return;}const {data:p,error}=await supabase.from("profiles").select("role").eq("id",data.session.user.id).single();if(!alive)return;if(error||!p?.role){await supabase.auth.signOut();location.replace("/login");return;}if(["owner","manager","cashier","kitchen","waiter"].includes(p.role))location.replace("/operations");else location.replace("/");});return()=>{alive=false}},[]);return <main className="page">Checking your staff access…</main>}
