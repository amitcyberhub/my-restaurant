"use client";
import {useCallback,useEffect,useState} from "react";
import Link from "next/link";
import {supabase} from "../../../lib/supabase";
type Section={section_key:string;eyebrow:string;title:string;description:string;secondary_text:string;quote:string};
const defaults:Section[]=[
{section_key:"story",eyebrow:"OUR STORY · OUR TABLE · YOUR MOMENTS",title:"Where every meal becomes a memory.",description:"We believe a restaurant is more than a place to eat. It is where families reconnect, friends laugh a little louder, and ordinary evenings turn into stories worth remembering.",secondary_text:"From the first warm welcome to the last bite, we bring people together with comforting flavours, heartfelt hospitality and moments made to be shared.",quote:"Good food fills the table. Good company fills the heart."},
{section_key:"history",eyebrow:"OUR HISTORY · ROOTED IN HOSPITALITY",title:"A little history. A lot of heart.",description:"Every memorable place begins with a simple idea: bring people together over food made with care. Our story is built around warm welcomes, familiar flavours and the joy of sharing a table.",secondary_text:"With every guest and every gathering, a new chapter becomes part of our journey. Thank you for being in our story.",quote:"The best traditions are the ones we create together."},
{section_key:"moments",eyebrow:"OUR MOMENTS · ROOFTOP · FAMILY · DINNER",title:"Little moments. Lasting memories.",description:"Sunset conversations, family dinners, birthday surprises and evenings under the open sky. These are the moments that make a meal unforgettable.",secondary_text:"Come for the food. Stay for the laughter, the stories and the people around your table.",quote:"Some evenings deserve to be remembered."},
{section_key:"visit",eyebrow:"OUR VISIT · YOUR TABLE IS WAITING",title:"Come as you are. Leave with a smile.",description:"Whether it is a relaxed family dinner, a catch-up with friends or a special celebration, we would love to welcome you.",secondary_text:"Choose your time, reserve your table and let us take care of the rest.",quote:"Your next favourite memory might begin with a reservation."}
];
const labels:Record<string,string>={story:"Our Story",history:"Our History",moments:"Our Moments",visit:"Our Visit"};
export default function WebsiteContentPage(){
 const [role,setRole]=useState("");const [sections,setSections]=useState<Section[]>(defaults);const [busy,setBusy]=useState(false);const [message,setMessage]=useState("");const [error,setError]=useState("");
 const load=useCallback(async()=>{const {data,error}=await supabase.from("restaurant_home_sections").select("*");if(error){setError(error.message);return;}setSections(defaults.map(d=>({...d,...(data||[]).find((x:any)=>x.section_key===d.section_key)})));},[]);
 useEffect(()=>{let active=true;supabase.auth.getSession().then(async({data})=>{if(!data.session){location.href="/login";return;}const {data:p}=await supabase.from("profiles").select("role").eq("id",data.session.user.id).single();if(!active)return;if(!p||!["owner","manager"].includes(p.role)){setError("Only Owner and Manager can edit homepage content.");return;}setRole(p.role);await load();});return()=>{active=false;};},[load]);
 const change=(key:string,field:keyof Section,value:string)=>setSections(old=>old.map(s=>s.section_key===key?{...s,[field]:value}:s));
 async function save(s:Section){setBusy(true);setError("");setMessage("");const {error}=await supabase.from("restaurant_home_sections").upsert({...s,updated_at:new Date().toISOString()},{onConflict:"section_key"});if(error)setError(error.message);else setMessage(labels[s.section_key]+" content saved.");setBusy(false);}
 if(!role&&!error)return <main className="page"><div className="panel">Checking staff access…</div></main>;
 return <main className="page website-content-page"><div className="page-head"><div><span className="eyebrow">CUSTOMER WEBSITE · BRAND STORY</span><h1>Homepage Content Studio</h1><p className="muted">Edit every story heading, description and emotional caption shown on the customer homepage.</p></div><div className="website-content-links"><Link className="btn-outline" href="/admin/photos">Manage Photos ↗</Link><Link className="btn" href="/operations">← Dashboard</Link></div></div>
 {error&&<p className="notice" role="alert">{error}</p>}{message&&<p className="notice">{message}</p>}
 <div className="website-content-intro"><b>One homepage. Four beautiful chapters.</b><span>Update the words here and replace matching photos in Website Photo Manager. Changes appear on the customer homepage after saving.</span></div>
 <div className="website-content-grid">{sections.map(s=><section className="panel website-content-card" key={s.section_key}><div className="website-content-card-head"><span>✦ {labels[s.section_key]}</span><small>HOME PAGE SECTION</small></div>
 <label>Small heading / eyebrow</label><input value={s.eyebrow} maxLength={100} onChange={e=>change(s.section_key,"eyebrow",e.target.value)}/>
 <label>Main heading</label><input value={s.title} maxLength={140} onChange={e=>change(s.section_key,"title",e.target.value)}/>
 <label>Main description</label><textarea rows={4} maxLength={700} value={s.description} onChange={e=>change(s.section_key,"description",e.target.value)}/>
 <label>Additional description</label><textarea rows={3} maxLength={700} value={s.secondary_text} onChange={e=>change(s.section_key,"secondary_text",e.target.value)}/>
 <label>Emotional quote / caption</label><textarea rows={2} maxLength={220} value={s.quote} onChange={e=>change(s.section_key,"quote",e.target.value)}/>
 <button className="btn" type="button" disabled={busy} onClick={()=>save(s)}>{busy?"Saving…":"Save "+labels[s.section_key]}</button>
 </section>)}</div>
 <div className="website-content-footer"><b>Want to change the photos too?</b><p>Open Photo Manager and upload photos under Our Story, Our History, Our Moments or Our Visit. Publish them to replace the sample images on your homepage.</p><Link className="btn" href="/admin/photos">Open Website Photo Manager ↗</Link></div>
 </main>;
}
