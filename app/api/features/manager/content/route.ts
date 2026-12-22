import {NextResponse} from "next/server";
import {requireRole} from "../../../../../lib/server-auth";
export async function PATCH(req:Request){
 try{const {db}=await requireRole(req,["owner"]);const b=await req.json();
 const allowed=["restaurant_name","logo_url","welcome_message","cover_image_url","instagram_url","instagram_reel_url","about_text","map_url","loyalty_points_per_100"];
 const patch:any={};for(const k of allowed)if(b[k]!==undefined)patch[k]=typeof b[k]==="string"?b[k].trim().slice(0,k==="about_text"?3000:k==="welcome_message"?180:1000):b[k];
 if(patch.logo_url && !/^https:\/\//i.test(patch.logo_url))return NextResponse.json({error:"Logo URL must start with https://"},{status:400});
 if(patch.instagram_reel_url){
   let parsed:URL;try{parsed=new URL(patch.instagram_reel_url)}catch{return NextResponse.json({error:"Enter a valid public Instagram Reel URL."},{status:400})}
   if(!["instagram.com","www.instagram.com"].includes(parsed.hostname.toLowerCase())||!/^\/(reel)\/[A-Za-z0-9_-]+\/?$/.test(parsed.pathname))return NextResponse.json({error:"Use a public Instagram Reel URL, for example instagram.com/reel/…"},{status:400});
 }
 if(!Object.keys(patch).length)return NextResponse.json({error:"No supported content fields supplied."},{status:400});
 const {error}=await db.from("restaurant_settings").update({...patch,updated_at:new Date().toISOString()}).eq("id",1);if(error)throw error;return NextResponse.json({ok:true});
 }catch(e:any){return NextResponse.json({error:e.message||"Content update failed."},{status:400})}
}
