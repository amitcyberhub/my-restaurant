 "use client";
import {useState} from "react";
export default function Admin(){const [n,setN]=useState("1");const [url,setUrl]=useState("");
 function make(){const base=window.location.origin;setUrl(`${base}/menu?table=${encodeURIComponent(n)}`);}
 return <main><h1>Admin · Table QR Links</h1><p className="muted">Create a direct link for each table. In this starter, QR links use table numbers; before public production, switch to unguessable table tokens and enforce table validation server-side.</p><label>Table number</label><input type="number" min="1" value={n} onChange={e=>setN(e.target.value)}/><button onClick={make}>Generate table link</button>{url&&<div className="card"><p>{url}</p><a className="btn" href={`https://api.qrserver.com/v1/create-qr-code/?size=300x300&data=${encodeURIComponent(url)}`} target="_blank" rel="noreferrer">Open QR image</a></div>}</main>;
}