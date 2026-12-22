"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { supabase } from "../../../lib/supabase";

type Photo = { id:string; storage_path:string; public_url:string; category:string; title:string; alt_text:string; is_published:boolean; display_order:number; created_at:string };
const CATEGORIES = ["Rooftop Moments","Warm Service","Family & Love","Food & Dishes","Offers & Events","Homepage Hero","Our Story","Our History","Our Moments","Our Visit"];

async function compressImage(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, 1800 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Your browser could not process this image.");
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, "image/webp", 0.82));
  if (!blob) throw new Error("Image compression failed. Please try another photo.");
  return blob;
}

export default function PhotoManagerPage() {
  const [role,setRole]=useState("");
  const [photos,setPhotos]=useState<Photo[]>([]);
  const [file,setFile]=useState<File|null>(null);
  const [category,setCategory]=useState(CATEGORIES[0]);
  const [title,setTitle]=useState("");
  const [alt,setAlt]=useState("");
  const [busy,setBusy]=useState(false);
  const [message,setMessage]=useState("");
  const [error,setError]=useState("");
  const [edits,setEdits]=useState<Record<string,{title:string;category:string;alt_text:string}>>({});
  const [replaceFiles,setReplaceFiles]=useState<Record<string,File>>({});

  const load=useCallback(async()=>{
    const {data,error}=await supabase.from("restaurant_gallery").select("*").order("display_order").order("created_at",{ascending:false});
    if(error){setError(error.message);return;}
    setPhotos((data||[]) as Photo[]);
  },[]);
  useEffect(()=>{
    let active=true;
    supabase.auth.getSession().then(async({data})=>{
      if(!data.session){location.href="/login";return;}
      const {data:profile}=await supabase.from("profiles").select("role").eq("id",data.session.user.id).single();
      if(!active)return;
      if(!profile||!["owner","manager"].includes(profile.role)){setError("Only Owner and Manager can manage restaurant photos.");return;}
      setRole(profile.role);
      await load();
    });
    return()=>{active=false;};
  },[load]);

  async function upload(e:React.FormEvent){
    e.preventDefault();setError("");setMessage("");
    if(!file){setError("Please select a photo first.");return;}
    if(!["image/jpeg","image/png","image/webp"].includes(file.type)){setError("Choose a JPG, PNG or WEBP image.");return;}
    if(file.size>10*1024*1024){setError("Original image must be 10 MB or smaller.");return;}
    setBusy(true);
    let path="";
    try{
      const {data:{session}}=await supabase.auth.getSession();
      if(!session)throw new Error("Please sign in again.");
      const compressed=await compressImage(file);
      path=`gallery/${Date.now()}-${crypto.randomUUID()}.webp`;
      const {error:uploadError}=await supabase.storage.from("restaurant-gallery").upload(path,compressed,{contentType:"image/webp",cacheControl:"31536000",upsert:false});
      if(uploadError)throw uploadError;
      const {data:{publicUrl}}=supabase.storage.from("restaurant-gallery").getPublicUrl(path);
      const {error:dbError}=await supabase.from("restaurant_gallery").insert({
        storage_path:path,public_url:publicUrl,category,title:title.trim(),alt_text:alt.trim()||title.trim()||"Purple Basil restaurant photo",created_by:session.user.id,is_published:true
      });
      if(dbError)throw dbError;
      setFile(null);setTitle("");setAlt("");
      const input=document.getElementById("gallery-file") as HTMLInputElement|null;if(input)input.value="";
      setMessage(`Photo uploaded and compressed: ${(file.size/1024/1024).toFixed(2)} MB → ${(compressed.size/1024/1024).toFixed(2)} MB.`);
      await load();
    }catch(e){if(path)await supabase.storage.from("restaurant-gallery").remove([path]);setError(e instanceof Error?e.message:"Photo upload failed.");}
    finally{setBusy(false);}
  }

  async function savePhoto(photo:Photo){
    setBusy(true);setError("");setMessage("");
    const draft=edits[photo.id]||{title:photo.title,category:photo.category,alt_text:photo.alt_text};
    let newPath=photo.storage_path;
    try{
      const replacement=replaceFiles[photo.id];
      if(replacement){
        if(!["image/jpeg","image/png","image/webp"].includes(replacement.type))throw new Error("Choose a JPG, PNG or WEBP image.");
        if(replacement.size>10*1024*1024)throw new Error("Image must be 10 MB or smaller.");
        const compressed=await compressImage(replacement);
        newPath=`gallery/${Date.now()}-${crypto.randomUUID()}.webp`;
        const {error:uploadError}=await supabase.storage.from("restaurant-gallery").upload(newPath,compressed,{contentType:"image/webp",cacheControl:"31536000",upsert:false});
        if(uploadError)throw uploadError;
      }
      const publicUrl=replacement?supabase.storage.from("restaurant-gallery").getPublicUrl(newPath).data.publicUrl:photo.public_url;
      const {error:updateError}=await supabase.from("restaurant_gallery").update({title:draft.title.trim(),category:draft.category,alt_text:draft.alt_text.trim()||draft.title.trim()||"Restaurant photo",storage_path:newPath,public_url:publicUrl}).eq("id",photo.id);
      if(updateError)throw updateError;
      if(replacement&&photo.storage_path!==newPath)await supabase.storage.from("restaurant-gallery").remove([photo.storage_path]);
      setReplaceFiles(old=>{const next={...old};delete next[photo.id];return next;});
      setEdits(old=>{const next={...old};delete next[photo.id];return next;});
      setMessage(replacement?"Photo replaced and details saved.":"Photo details saved.");
      await load();
    }catch(e){if(newPath!==photo.storage_path)await supabase.storage.from("restaurant-gallery").remove([newPath]);setError(e instanceof Error?e.message:"Could not save photo.");}
    finally{setBusy(false);}
  }

  async function toggle(photo:Photo){
    setError("");setMessage("");
    const {error}=await supabase.from("restaurant_gallery").update({is_published:!photo.is_published}).eq("id",photo.id);
    if(error)setError(error.message);else{setMessage(photo.is_published?"Photo hidden from website.":"Photo published on website.");await load();}
  }
  async function remove(photo:Photo){
    if(!confirm("Delete this photo permanently?"))return;
    setBusy(true);setError("");setMessage("");
    const {error:dbError}=await supabase.from("restaurant_gallery").delete().eq("id",photo.id);
    if(dbError){setError(dbError.message);setBusy(false);return;}
    const {error:storageError}=await supabase.storage.from("restaurant-gallery").remove([photo.storage_path]);
    if(storageError)setError("Photo record deleted, but storage cleanup failed: "+storageError.message);
    else setMessage("Photo deleted.");
    await load();setBusy(false);
  }

  if(!role&&!error)return <main className="page"><div className="panel">Checking staff access…</div></main>;
  return <main className="page">
    <div className="page-head"><div><span className="eyebrow">PURPLE BASIL · WEBSITE CONTENT</span><h1>Photo Manager</h1><p className="muted">Owner / Manager · Upload, replace and publish photos for Our Story, Our History, Our Moments and Our Visit.</p></div><div style={{display:"flex",gap:8,flexWrap:"wrap"}}><Link className="btn-outline" href="/admin/website-content">Edit Homepage Story ↗</Link><Link className="btn" href="/operations">← Dashboard</Link></div></div>
    {error&&<p className="notice" role="alert">{error}</p>}{message&&<p className="notice">{message}</p>}
    <form className="panel form-grid" onSubmit={upload}>
      <h2>Upload a restaurant photo</h2>
      <p className="muted">JPG, PNG or WEBP · Max original 10 MB. Images are resized to max 1800px and converted to WEBP automatically in your browser.</p>
      <label htmlFor="gallery-file">Choose photo</label><input id="gallery-file" type="file" accept="image/jpeg,image/png,image/webp" onChange={e=>setFile(e.target.files?.[0]||null)} required/>
      <label htmlFor="gallery-category">Photo category</label><select id="gallery-category" value={category} onChange={e=>setCategory(e.target.value)}>{CATEGORIES.map(c=><option key={c}>{c}</option>)}</select>
      <label htmlFor="gallery-title">Title (optional)</label><input id="gallery-title" value={title} onChange={e=>setTitle(e.target.value)} maxLength={100} placeholder="Rooftop sunset dining"/>
      <label htmlFor="gallery-alt">Image description (accessibility)</label><input id="gallery-alt" value={alt} onChange={e=>setAlt(e.target.value)} maxLength={180} placeholder="Guests enjoying rooftop dining"/>
      {file&&<p className="muted">Selected: {file.name} · {(file.size/1024/1024).toFixed(2)} MB</p>}
      <button className="btn" disabled={busy||!role}>{busy?"Processing & uploading…":"Compress and upload photo"}</button>
    </form>
    <section className="panel" style={{marginTop:20}}>
      <div className="page-head"><div><h2>Uploaded photos</h2><p className="muted">{photos.length} photos · Published photos appear on the homepage gallery.</p></div></div>
      <div className="photo-manager-grid">{photos.map(p=>{
        const draft=edits[p.id]||{title:p.title,category:p.category,alt_text:p.alt_text};
        return <article className="panel photo-edit-card" key={p.id} style={{padding:12}}>
          <img src={p.public_url} alt={p.alt_text} loading="lazy" style={{width:"100%",height:180,objectFit:"cover",borderRadius:12}}/>
          <label>Photo title</label><input value={draft.title} maxLength={100} onChange={e=>setEdits(old=>({...old,[p.id]:{...draft,title:e.target.value}}))}/>
          <label>Category</label><select value={draft.category} onChange={e=>setEdits(old=>({...old,[p.id]:{...draft,category:e.target.value}}))}>{CATEGORIES.map(c=><option key={c}>{c}</option>)}</select>
          <label>Image description</label><input value={draft.alt_text} maxLength={180} onChange={e=>setEdits(old=>({...old,[p.id]:{...draft,alt_text:e.target.value}}))}/>
          <label>Replace photo</label><input type="file" accept="image/jpeg,image/png,image/webp" onChange={e=>{const selected=e.target.files?.[0];setReplaceFiles(old=>{const next={...old};if(selected)next[p.id]=selected;else delete next[p.id];return next;});}}/>
          <small className="sub">{p.is_published?"Published on homepage":"Hidden from homepage"}</small>
          <div style={{display:"flex",gap:8,flexWrap:"wrap",marginTop:10}}>
            <button className="btn" type="button" disabled={busy} onClick={()=>savePhoto(p)}>Save / Replace</button>
            <button className="btn-outline" type="button" disabled={busy} onClick={()=>toggle(p)}>{p.is_published?"Hide":"Publish"}</button>
            <button className="btn-outline" type="button" disabled={busy} onClick={()=>remove(p)}>Delete</button>
          </div>
        </article>;
      })}</div>
      {!photos.length&&<p className="muted">No photos uploaded yet.</p>}
    </section>
  </main>;
}
