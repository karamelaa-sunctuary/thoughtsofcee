"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";

type Slide = { slide_number:number; dialogue:string; on_image_text:string; artwork_url:string|null; artwork_name:string };
type Review = { job_id:string; task_id:string; title:string; slides:Slide[]; audio_url:string|null; duration_seconds:number; voice_status:string; video_status:string; video_url?:string|null; video_mime_type?:string; mini_kar_audio_url?:string|null; mini_kar_dialogue?:{slide_number:number;text:string;on_image_text?:string|null}[]; };

const W=1080, H=1920;
function wrap(ctx:CanvasRenderingContext2D, text:string, max:number) {
  const words=text.split(/\s+/); const lines:string[]=[]; let line="";
  for(const word of words){const next=line?line+" "+word:word;if(ctx.measureText(next).width>max&&line){lines.push(line);line=word;}else line=next;}
  if(line)lines.push(line);return lines;
}
function drawCover(ctx:CanvasRenderingContext2D,img:HTMLImageElement){
  const scale=Math.max(W/img.width,H/img.height),w=img.width*scale,h=img.height*scale;
  ctx.drawImage(img,(W-w)/2,(H-h)/2,w,h);
}
function loadImage(src:string){return new Promise<HTMLImageElement>((resolve,reject)=>{const img=new Image();img.crossOrigin="anonymous";img.onload=()=>resolve(img);img.onerror=()=>reject(new Error("An approved artwork image could not be loaded. Check storage access and try again."));img.src=src;});}

export function StudioVideoMaker(){

 const [review,setReview]=useState<Review|null>(null),[loading,setLoading]=useState(true),[error,setError]=useState(""),[status,setStatus]=useState(""),[rendering,setRendering]=useState(false),[progress,setProgress]=useState(0),[includeVoice,setIncludeVoice]=useState(true),[headline,setHeadline]=useState(""),[subline,setSubline]=useState(""),[preview,setPreview]=useState<string|null>(null);
 const canvasRef=useRef<HTMLCanvasElement>(null);
 useEffect(()=>{let active=true;fetch("/api/studio/production/review",{cache:"no-store"}).then(async r=>{const d=await r.json();if(!r.ok)throw new Error(d.error||"Private production could not be loaded.");if(active){setReview(d);setHeadline(d.title||"");setPreview(d.video_url||null);if(d.video_url)setStatus("Previously rendered private video loaded.");}}).catch(e=>active&&setError(e.message||"Could not load production.")).finally(()=>active&&setLoading(false));return()=>{active=false;};},[]);
 async function render(){
  if(!review||!canvasRef.current)return;if(!review.audio_url||review.voice_status!=="rendered_private"){setError("Kar’s energetic narration is not ready yet. Render it privately in Founder Voice first.");return;}setRendering(true);setError("");setStatus("Preparing approved artwork…");setProgress(0);
  let audioContext:AudioContext|undefined,stream:MediaStream|undefined,recorder:MediaRecorder|undefined;
  try{
   const slides=review.slides.filter(s=>s.artwork_url);if(!slides.length)throw new Error("No approved artwork is available in this production.");
   const images=await Promise.all(slides.map(s=>loadImage(s.artwork_url!)));
   const audioBlob=includeVoice?await (await fetch(review.audio_url)).blob():null;
   const audioEl=audioBlob?new Audio(URL.createObjectURL(audioBlob)):null;
   if(audioEl){audioEl.preload="auto";await new Promise<void>((resolve,reject)=>{audioEl.oncanplaythrough=()=>resolve();audioEl.onerror=()=>reject(new Error("Narration audio could not be prepared."));audioEl.load();});}
   const canvas=canvasRef.current,ctx=canvas.getContext("2d");if(!ctx)throw new Error("Canvas rendering is unavailable.");
   canvas.width=W;canvas.height=H;
   const canvasStream=canvas.captureStream(30);stream=canvasStream;
   if(audioEl){
    audioContext=new AudioContext();await audioContext.resume();const source=audioContext.createMediaElementSource(audioEl);const dest=audioContext.createMediaStreamDestination();source.connect(dest);source.connect(audioContext.destination);dest.stream.getAudioTracks().forEach(t=>stream!.addTrack(t));
   }
   const mime=["video/mp4;codecs=avc1.42E01E,mp4a.40.2","video/mp4","video/webm;codecs=vp9,opus","video/webm;codecs=vp8,opus","video/webm"].find(t=>MediaRecorder.isTypeSupported(t));
   if(!mime)throw new Error("This browser does not support WebM recording. Try the latest Chrome or Edge.");
   const chunks:BlobPart[]=[];recorder=new MediaRecorder(stream,{mimeType:mime,videoBitsPerSecond:5000000});recorder.ondataavailable=e=>{if(e.data.size)chunks.push(e.data);};
   const finished=new Promise<Blob>((resolve,reject)=>{recorder!.onstop=()=>resolve(new Blob(chunks,{type:mime}));recorder!.onerror=()=>reject(new Error("The browser video renderer stopped unexpectedly."));});
   const total=Math.max(8,includeVoice?review.duration_seconds:slides.length*3.2);const perSlide=total/slides.length;let start=performance.now();
   if(audioEl){audioEl.currentTime=0;await audioEl.play();}
   recorder.start(500);setStatus("Rendering video in your browser…");
   await new Promise<void>((resolve,reject)=>{
    let settled=false;
    let timer:number|undefined,watchdog:number|undefined;
    const finish=(error?:Error)=>{if(settled)return;settled=true;if(timer!==undefined)window.clearInterval(timer);if(watchdog!==undefined)window.clearTimeout(watchdog);if(error)reject(error);else resolve();};
    const draw=()=>{const elapsed=(performance.now()-start)/1000;const idx=Math.min(slides.length-1,Math.floor(elapsed/perSlide));ctx.fillStyle="#171411";ctx.fillRect(0,0,W,H);drawCover(ctx,images[idx]);
      const fade=ctx.createLinearGradient(0,H*.55,0,H);fade.addColorStop(0,"rgba(0,0,0,0)");fade.addColorStop(1,"rgba(0,0,0,.78)");ctx.fillStyle=fade;ctx.fillRect(0,0,W,H);
      ctx.textAlign="center";ctx.fillStyle="#fff";ctx.shadowColor="rgba(0,0,0,.35)";ctx.shadowBlur=8;
      if(headline.trim()){ctx.font="bold 42px Arial";ctx.fillText(headline.trim().toUpperCase().slice(0,52),W/2,150);}
      const copy=(slides[idx].on_image_text||slides[idx].dialogue.replace(/^(Kar|Mini Kar):\\s*/i,"")).trim();
      // Typewriter reveal: each scene writes its copy onto the frame instead of showing it all at once.
      const sceneElapsed=Math.max(0,elapsed-idx*perSlide);
      const typingDuration=Math.min(perSlide*.84,Math.max(1.15,copy.length*.052));
      const typedCount=Math.min(copy.length,Math.floor(copy.length*Math.min(1,sceneElapsed/typingDuration)));
      const typedCopy=copy.slice(0,typedCount);
      ctx.font="bold 62px Arial";const lines=wrap(ctx,typedCopy,850).slice(0,5);const lineH=82;const textCenterY=H*.56;let y=textCenterY-(Math.max(1,lines.length)-1)*lineH/2;
      lines.forEach(line=>{ctx.fillText(line,W/2,y);y+=lineH;});
      // Keep the typewriter cursor with the centered text block, safely above the lower UI-safe area.
      if(typedCount<copy.length&&Math.floor(elapsed*3)%2===0){
        const lastLine=lines[lines.length-1]||"";
        const caretX=W/2+ctx.measureText(lastLine).width/2+8;
        const caretY=textCenterY-(Math.max(1,lines.length)-1)*lineH/2+(Math.max(1,lines.length)-1)*lineH;
        ctx.fillRect(caretX,caretY-48,4,56);
      }
      ctx.shadowBlur=0;ctx.fillStyle="rgba(255,255,255,.78)";ctx.font="24px Arial";ctx.fillText("THOUGHTS OF CEE",W/2,H-90);
      const pct=Math.min(99,Math.floor(elapsed/total*100));setProgress(pct);
      if(elapsed>=total)finish();
    };
    timer=window.setInterval(draw,100);
    watchdog=window.setTimeout(()=>finish(new Error("Video rendering timed out. Keep this tab active and try again; no video was published.")),Math.ceil((total+20)*1000));
    draw();
   });
   if(audioEl){audioEl.pause();}recorder.stop();const blob=await finished;setStatus(`Saving private ${blob.type.toLowerCase().includes("mp4")?"MP4":"WebM"} video to Production…`);const form=new FormData();const isMp4=blob.type.toLowerCase().includes("mp4");form.append("video",blob,isMp4?"thoughts-of-cee-preview.mp4":"thoughts-of-cee-preview.webm");form.append("title",headline);form.append("job_id",review.job_id);
   const saved=await fetch("/api/studio/production/video-save",{method:"POST",body:form});const data=await saved.json();if(!saved.ok)throw new Error(data.error||"Video could not be saved.");
   setPreview(data.video_url||null);setReview(current=>current?{...current,video_mime_type:data.mime_type||blob.type}:current);setProgress(100);setStatus(`Private ${data.mime_type==="video/mp4"?"MP4":"WebM"} video saved. Ready for Founder Review.`);
  }catch(e){setError(e instanceof Error?e.message:"Video rendering failed.");setStatus("Rendering stopped.");}
  finally{stream?.getTracks().forEach(t=>t.stop());await audioContext?.close().catch(()=>{});setRendering(false);}
 }
 return <main className="min-h-screen bg-[#EAE4DB] px-5 py-10 text-black sm:px-10"><div className="mx-auto max-w-5xl">
  <Link href="/studio" className="text-[10px] font-bold uppercase tracking-[.18em] text-[#765D4B] underline underline-offset-4">← Founder Studio</Link>
  <p className="mt-12 text-[10px] font-bold uppercase tracking-[.22em] text-[#765D4B]">Production tools · Browser renderer</p><h1 className="mt-3 text-6xl leading-[.9] [font-family:Impact,Haettenschweiler,'Arial_Narrow_Bold',sans-serif]">STUDIO VIDEO MAKER.</h1>
  <p className="mt-5 max-w-2xl text-sm leading-7 text-[#514941]">Turn approved production artwork and narration into a private vertical video. Rendering happens in this browser — no video-generation API.</p>
  {loading?<p className="mt-10">Loading private production…</p>:error&&!review?<p className="mt-8 text-sm text-red-800">{error}</p>:review&&<>
   <section className="mt-8 grid gap-6 md:grid-cols-[1fr_320px]"><div className="border border-[#CFC4B7] bg-[#F5F0E9] p-6">
    <p className="text-[10px] font-bold uppercase tracking-[.16em] text-[#765D4B]">Current private production</p><h2 className="mt-2 text-2xl font-semibold">{review.title}</h2><p className="mt-2 text-xs text-[#6B625A]">{review.slides.length} scenes · {review.audio_url?`${Math.round(review.duration_seconds)} sec narration ready`:"Energetic narration pending"} · 9:16</p>
    <label className="mt-6 block text-[10px] font-bold uppercase tracking-wider text-[#765D4B]">Video headline</label><input value={headline} onChange={e=>setHeadline(e.target.value)} maxLength={52} className="mt-2 w-full border border-[#CFC4B7] bg-[#EAE4DB] p-3 text-sm"/>
    <label className="mt-5 block text-[10px] font-bold uppercase tracking-wider text-[#765D4B]">Include Kar narration</label><input type="checkbox" checked={includeVoice} disabled className="mt-2"/> <span className="text-sm">Use existing private voice track</span>
    <p className="mt-5 text-xs leading-5 text-[#6B625A]">Approved artwork is used as still scenes with simple editorial cuts and text overlays. Kar’s energetic narration is required and mixed into the browser recording. The render remains locked until the voice track is ready.</p>
    <button onClick={render} disabled={rendering || !review.audio_url || review.voice_status!=="rendered_private"} className="mt-7 bg-black px-6 py-4 text-[10px] font-bold uppercase tracking-[.16em] text-[#EAE4DB] disabled:opacity-50">{rendering?"Rendering privately…":review.audio_url?"Render private video":"Waiting for Kar’s energetic voice"}</button>
    {rendering&&<div className="mt-4"><div className="h-2 bg-[#D8CFC5]"><div className="h-2 bg-black transition-all" style={{width:progress+"%"}}/></div><p className="mt-2 text-xs text-[#765D4B]">{status} {progress}%</p></div>}
    {!rendering&&status&&<p className="mt-4 text-xs text-[#765D4B]">{status}</p>}{error&&<p className="mt-4 text-sm text-red-800">{error}</p>}
   </div><div className="border border-[#CFC4B7] bg-[#F5F0E9] p-4"><p className="text-[10px] font-bold uppercase tracking-wider text-[#765D4B]">Scene artwork</p><div className="mt-3 grid grid-cols-2 gap-2">{review.slides.map(s=><div key={s.slide_number} className="overflow-hidden border border-[#CFC4B7]"><div className="aspect-[9/16] bg-[#D8CFC5]">{s.artwork_url&&<img src={s.artwork_url} alt={s.artwork_name||"Approved scene"} className="h-full w-full object-cover"/>}</div><p className="p-2 text-[10px]">Scene {s.slide_number}</p></div>)}</div></div></section>
   {preview&&<section className="mt-6 border border-[#8B9A79] bg-[#EEF0E8] p-6"><p className="text-[10px] font-bold uppercase tracking-wider">Private render complete</p><video controls src={preview} className="mt-4 max-h-[70vh] w-full bg-black"/><a href={preview} download={`thoughts-of-cee-private-preview.${review.video_mime_type==="video/mp4"?"mp4":"webm"}`} className="mt-4 inline-block text-xs font-bold underline">Download private {review.video_mime_type==="video/mp4"?"MP4":"WebM"} preview</a></section>}
  </>}
  <canvas ref={canvasRef} className="hidden"/>
  <p className="mt-10 text-[10px] leading-5 text-[#766D64]">Browser support: Chrome / Edge recommended. MP4 is recorded natively when this browser supports it; otherwise the renderer safely falls back to WebM. Editable timeline controls are a future upgrade. All output remains private and requires Founder review.</p>
 </div></main>;
}

export default StudioVideoMaker;
