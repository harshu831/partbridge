import {useEffect,useState,FormEvent} from 'react'
import {Search,Package,Bell,LayoutDashboard,Shield,LogOut,Plus,ClipboardList,Phone,MessageCircle} from 'lucide-react'
import {sb,q} from './supabase'
import {rankMatches,AREA_CENTROIDS} from './matching'

const AREAS=Object.keys(AREA_CENTROIDS)
const CATS=['Bearings','Sensors','Belts','Valves','Motors','Electrical components','Hydraulic components','Pneumatic components','Other industrial parts']
const STAT:Record<string,string>={submitted:'Request Submitted',searching:'Searching for Suppliers',match_found:'Match Found',supplier_contacted:'Supplier Contacted',part_reserved:'Part Reserved',fulfilled:'Fulfilled',cancelled:'Cancelled'}
const URG:Record<string,string>={production_stopped:'Production stopped',critical_24h:'Critical: within 24 hours',planned_3d:'Planned: within 3 days'}
const I=(p:any)=><input className="border rounded-lg px-3 py-2 w-full bg-white" {...p}/>
const Sel=({o,...p}:any)=><select className="border rounded-lg px-3 py-2 w-full bg-white" {...p}>{o.map((x:any)=>Array.isArray(x)?<option key={x[0]} value={x[0]}>{x[1]}</option>:<option key={x}>{x}</option>)}</select>
const C=({children}:any)=><div className="bg-white rounded-xl p-4 shadow-sm">{children}</div>
const Btn=(p:any)=><button {...p} className={`rounded-lg px-4 py-2 text-white font-medium disabled:opacity-50 ${p.alt?'bg-teal':'bg-brand'}`}/>
const L=({t,children}:any)=><label className="block text-sm font-medium space-y-1"><span>{t}</span>{children}</label>

function useQ(f:()=>Promise<any>,deps:any[]=[]){
  const [d,setD]=useState<any>(null),[e,setE]=useState('')
  const load=()=>f().then(r=>{setD(r);setE('')}).catch(x=>{setD([]);setE(x.message)})
  useEffect(()=>{load()},deps); return [d,load,e] as const
}
const Err=({e}:any)=>e?<p className="text-red-600 text-sm">Error: {e}</p>:null
const Load=({d}:any)=>d===null?<p className="text-slate-500">Loading...</p>:null

function Auth({say}:any){
  const [reg,setReg]=useState(false),[b,setB]=useState(false)
  const go=async(e:FormEvent<HTMLFormElement>)=>{e.preventDefault();setB(true)
    const f=Object.fromEntries(new FormData(e.currentTarget)) as any
    try{
      if(reg){const {data,error}=await sb.auth.signUp({email:f.email,password:f.password,options:{data:{role:f.role,full_name:f.name,org:f.org,area:f.area}}})
        if(error)throw error; if(!data.session)say('Account created. Confirm your email, then log in.')}
      else{const {error}=await sb.auth.signInWithPassword({email:f.email,password:f.password});if(error)throw error}
    }catch(x:any){say(x.message,false)} setB(false)}
  return <div className="min-h-screen grid place-items-center p-4"><form onSubmit={go} className="bg-white rounded-xl p-6 w-full max-w-sm space-y-3 shadow">
    <h1 className="text-2xl font-bold text-navy">PartBridge</h1><p className="text-teal text-sm">Find the part. Restart the line.</p>
    {reg&&<><I name="name" placeholder="Your name" required/><I name="org" placeholder="Factory / company name" required/>
      <Sel name="role" o={[['factory','Factory / Buyer'],['supplier','Supplier / Dealer']]}/><Sel name="area" o={AREAS}/></>}
    <I name="email" type="email" placeholder="Email" required/><I name="password" type="password" minLength={6} placeholder="Password (6+)" required/>
    <Btn disabled={b}>{reg?'Register':'Log in'}</Btn>
    <button type="button" className="block text-sm text-brand" onClick={()=>setReg(!reg)}>{reg?'Have an account? Log in':'New here? Register'}</button></form></div>
}

function PartCard({p,m,uid,reqId,say}:any){
  const [o,setO]=useState(false),[msg,setMsg]=useState('')
  const i=Array.isArray(p.inventory)?p.inventory[0]:p.inventory, s=p.suppliers
  const send=async()=>{try{await q(sb.from('enquiries').insert({part_id:p.id,supplier_id:s.id,buyer_id:uid,request_id:reqId||null,message:msg}));say('Enquiry sent');setO(false);setMsg('')}catch(e:any){say(e.message,false)}}
  return <C><div className="flex justify-between gap-2"><div><b>{p.name}</b><div className="text-sm text-slate-600">{p.part_number||'No part no.'} · {p.brand||'No brand'} · {p.category}</div></div>
    {m&&<span className={`text-xs font-semibold rounded px-2 py-1 h-fit text-white ${m.score>=90?'bg-teal':m.score>=70?'bg-brand':m.score>=50?'bg-amber-500':'bg-slate-400'}`}>{m.score} · {m.label}</span>}</div>
    <div className="text-sm mt-2 grid grid-cols-2 gap-1"><span>Qty: {i?.quantity??0} ({i?.status})</span><span>Price: {i?.price!=null?`₹${i.price}`:'n/a'}</span><span>Condition: {i?.condition}</span>
      <span>{s?.name} {s?.verified?'✔ Verified':'(unverified)'}</span><span>{s?.area}</span><span>{m?.distanceKm!=null?`~${m.distanceKm} km (area estimate)`:'Distance unknown'}</span></div>
    <button className="text-brand text-sm mt-2" onClick={()=>setO(!o)}>{o?'Hide details':'Details & contact'}</button>
    {o&&<div className="mt-2 space-y-2 text-sm border-t pt-2"><p>Specs: {p.specifications||'None provided'} <i>(unverified)</i></p>
      {m&&<><ul className="list-disc pl-5">{m.reasons.map((r:string)=><li key={r}>{r}</li>)}</ul><ul className="list-disc pl-5 text-amber-700">{m.warnings.map((r:string)=><li key={r}>{r}</li>)}</ul></>}
      <div className="flex gap-3">{s?.phone&&<a className="text-brand flex gap-1" href={`tel:${s.phone}`}><Phone size={16}/>Call</a>}
        {s?.whatsapp&&<a className="text-teal flex gap-1" target="_blank" href={`https://wa.me/${s.whatsapp.replace(/\D/g,'')}`}><MessageCircle size={16}/>WhatsApp</a>}</div>
      <textarea className="border rounded-lg p-2 w-full" placeholder="Message to supplier" value={msg} onChange={e=>setMsg(e.target.value)}/><Btn disabled={!msg.trim()} onClick={send}>Send enquiry</Btn></div>}</C>
}

const getParts=()=>q(sb.from('spare_parts').select('*,suppliers(*),inventory(*)').eq('flagged',false).limit(500))
const cand=(p:any)=>{const i=Array.isArray(p.inventory)?p.inventory[0]:p.inventory;return{partId:p.id,name:p.name,partNumber:p.part_number,category:p.category,quantity:i?.quantity??0,status:i?.status??'out_of_stock',area:p.suppliers?.area}}

function Find({uid,area,say}:any){
  const [f,setF]=useState({q:'',cat:'',cond:'',max:'',km:'',stock:true})
  const [d,,e]=useQ(()=>getParts(),[])
  if(d===null)return <Load d={d}/>
  const t=f.q.toLowerCase()
  const rows=d.filter((p:any)=>!t||[p.name,p.part_number,p.brand,p.category,p.specifications].some((x:string)=>(x||'').toLowerCase().includes(t))).filter((p:any)=>!f.cat||p.category===f.cat)
  const ranked=rankMatches({partName:f.q,partNumber:f.q,category:f.cat||undefined,quantity:1,area},rows.map(cand)).map(m=>({m,p:rows.find((p:any)=>p.id===m.partId)}))
    .filter(({m,p}:any)=>{const i=Array.isArray(p.inventory)?p.inventory[0]:p.inventory
      return (!f.cond||i?.condition===f.cond)&&(!f.max||(i?.price??0)<=+f.max)&&(!f.km||(m.distanceKm!=null&&m.distanceKm<=+f.km))&&(!f.stock||(i&&i.quantity>0&&i.status!=='out_of_stock'))})
  return <div className="space-y-3"><I placeholder="Search name, part number, brand, category, specs" value={f.q} onChange={(e:any)=>setF({...f,q:e.target.value})}/>
    <div className="grid grid-cols-2 md:grid-cols-5 gap-2"><Sel value={f.cat} onChange={(e:any)=>setF({...f,cat:e.target.value})} o={[['','All categories'],...CATS]}/>
      <Sel value={f.cond} onChange={(e:any)=>setF({...f,cond:e.target.value})} o={[['','Any condition'],'new','used','refurbished']}/>
      <I type="number" placeholder="Max price ₹" value={f.max} onChange={(e:any)=>setF({...f,max:e.target.value})}/>
      <I type="number" placeholder="Max km" value={f.km} onChange={(e:any)=>setF({...f,km:e.target.value})}/>
      <label className="flex gap-2 items-center text-sm"><input type="checkbox" checked={f.stock} onChange={e=>setF({...f,stock:e.target.checked})}/>In stock only</label></div>
    <Err e={e}/>{!ranked.length&&<p>No parts found.</p>}{ranked.map(({m,p}:any)=><PartCard key={p.id} p={p} m={m} uid={uid} say={say}/>)}</div>
}

function Request({uid,fac,say}:any){
  const [res,setRes]=useState<any>(null),[b,setB]=useState(false)
  const go=async(e:FormEvent<HTMLFormElement>)=>{e.preventDefault();setB(true)
    const f=Object.fromEntries(new FormData(e.currentTarget)) as any
    try{
      const r=(await q(sb.from('part_requests').insert({factory_id:fac.id,part_name:f.part_name,part_number:f.part_number||null,category:f.category,quantity:+f.quantity,brand_preference:f.brand||null,
        specifications:f.specs||null,urgency:f.urgency,max_budget:f.budget?+f.budget:null,contact_phone:f.phone,location_text:f.area,status:'searching'}).select()))[0]
      const parts=await getParts()
      const ms=rankMatches({partName:f.part_name,partNumber:f.part_number,category:f.category,quantity:+f.quantity,area:f.area},parts.map(cand)).filter(m=>m.score>0).slice(0,10)
      if(ms.length){await q(sb.from('matches').insert(ms.map(m=>({request_id:r.id,part_id:m.partId,score:m.score,reasons:m.reasons}))));await q(sb.from('part_requests').update({status:'match_found'}).eq('id',r.id))}
      setRes({r,rows:ms.map(m=>({m,p:parts.find((p:any)=>p.id===m.partId)}))});say('Request submitted')
    }catch(x:any){say(x.message,false)} setB(false)}
  if(res)return <div className="space-y-3"><C><b>{res.r.part_name}</b> submitted. {res.rows.length} possible match(es). Track it under Tracking.</C>
    {res.rows.map(({m,p}:any)=><PartCard key={p.id} p={p} m={m} uid={uid} reqId={res.r.id} say={say}/>)}<Btn onClick={()=>setRes(null)}>New request</Btn></div>
  return <form onSubmit={go} className="bg-white rounded-xl p-4 grid md:grid-cols-2 gap-3">
    <L t="Part name"><I name="part_name" required/></L><L t="Part number"><I name="part_number"/></L><L t="Category"><Sel name="category" o={CATS}/></L>
    <L t="Quantity"><I name="quantity" type="number" min={1} defaultValue={1} required/></L><L t="Brand preference"><I name="brand"/></L>
    <L t="Urgency"><Sel name="urgency" o={Object.entries(URG)}/></L><L t="Max budget ₹"><I name="budget" type="number" min={0}/></L>
    <L t="Contact number"><I name="phone" required/></L><L t="Factory location"><Sel name="area" defaultValue={fac?.area} o={AREAS}/></L>
    <div className="md:col-span-2"><L t="Technical specifications"><textarea name="specs" className="border rounded-lg p-2 w-full"/></L></div>
    <Btn disabled={b}>{b?'Searching...':'Post request & find matches'}</Btn></form>
}

function Track({say}:any){
  const [d,load,e]=useQ(()=>q(sb.from('part_requests').select('*,matches(count)').order('created_at',{ascending:false})),[])
  const set=async(id:string,s:string)=>{try{await q(sb.from('part_requests').update({status:s,fulfilled_at:s==='fulfilled'?new Date().toISOString():null}).eq('id',id));say('Status updated');load()}catch(x:any){say(x.message,false)}}
  return <div className="space-y-3"><Load d={d}/><Err e={e}/>{d?.length===0&&<p>No requests yet.</p>}{d?.map((r:any)=><C key={r.id}><b>{r.part_name}</b> {r.part_number&&`(${r.part_number})`} ×{r.quantity}
    <div className="text-sm text-slate-600">{URG[r.urgency]} · {r.matches?.[0]?.count??0} matches · {new Date(r.created_at).toLocaleString()}</div>
    <Sel value={r.status} onChange={(e:any)=>set(r.id,e.target.value)} o={Object.entries(STAT)}/></C>)}</div>
}

function Reqs(){const [d,,e]=useQ(()=>q(sb.from('part_requests').select('*').not('status','in','(fulfilled,cancelled)').order('created_at',{ascending:false})),[])
  return <div className="space-y-3"><Load d={d}/><Err e={e}/>{d?.map((r:any)=><C key={r.id}><b>{r.part_name}</b> {r.part_number} ×{r.quantity}<div className="text-sm">{URG[r.urgency]} · {r.location_text} · {r.max_budget?`budget ₹${r.max_budget}`:'no budget set'}</div>
    <a className="text-brand text-sm" href={`tel:${r.contact_phone}`}>Call {r.contact_phone}</a></C>)}</div>}

function Enq({role,say}:any){
  const [d,load,e]=useQ(()=>q(sb.from('enquiries').select('*,spare_parts(name),suppliers(name)').order('created_at',{ascending:false})),[])
  const [r,setR]=useState<any>({})
  const reply=async(id:string)=>{try{await q(sb.from('enquiries').update({reply:r[id],replied_at:new Date().toISOString()}).eq('id',id));say('Reply sent');load()}catch(x:any){say(x.message,false)}}
  return <div className="space-y-3"><Load d={d}/><Err e={e}/>{d?.length===0&&<p>No enquiries.</p>}{d?.map((n:any)=><C key={n.id}><b>{n.spare_parts?.name}</b> · {n.suppliers?.name}
    <p className="text-sm">“{n.message}”</p>{n.reply?<p className="text-sm text-teal">Reply: {n.reply}</p>:role==='supplier'&&<div className="mt-2 space-y-2"><textarea className="border rounded-lg p-2 w-full" onChange={e=>setR({...r,[n.id]:e.target.value})}/><Btn disabled={!r[n.id]?.trim()} onClick={()=>reply(n.id)}>Reply</Btn></div>}</C>)}</div>
}

function Inv({sup,say}:any){
  const [d,load,e]=useQ(()=>q(sb.from('spare_parts').select('*,inventory(*)').eq('supplier_id',sup.id).order('created_at',{ascending:false})),[])
  const up=async(pid:string,v:any)=>{try{await q(sb.from('inventory').update(v).eq('part_id',pid));say('Saved');load()}catch(x:any){say(x.message,false)}}
  const del=async(id:string)=>{if(!confirm('Delete this listing?'))return;try{await q(sb.from('spare_parts').delete().eq('id',id));say('Deleted');load()}catch(x:any){say(x.message,false)}}
  return <div className="space-y-3"><Load d={d}/><Err e={e}/>{d?.length===0&&<p>No listings yet.</p>}{d?.map((p:any)=>{const i=Array.isArray(p.inventory)?p.inventory[0]:p.inventory;return <C key={p.id}><b>{p.name}</b> <span className="text-sm">{p.part_number}</span>{p.flagged&&<span className="text-red-600 text-xs"> flagged by admin</span>}
    <div className="grid grid-cols-3 gap-2 mt-2"><I type="number" min={0} defaultValue={i?.quantity} onBlur={(e:any)=>+e.target.value!==i?.quantity&&up(p.id,{quantity:+e.target.value})}/>
      <I type="number" min={0} defaultValue={i?.price} onBlur={(e:any)=>+e.target.value!==+i?.price&&up(p.id,{price:+e.target.value})}/>
      <Sel value={i?.status} onChange={(e:any)=>up(p.id,{status:e.target.value})} o={[['available','Available'],['limited','Limited Stock'],['reserved','Reserved'],['out_of_stock','Out of Stock']]}/></div>
    <button className="text-red-600 text-sm mt-1" onClick={()=>del(p.id)}>Delete</button></C>})}</div>
}

function Add({sup,say}:any){
  const go=async(e:FormEvent<HTMLFormElement>)=>{e.preventDefault();const form=e.currentTarget;const f=Object.fromEntries(new FormData(form)) as any
    try{const p=(await q(sb.from('spare_parts').insert({supplier_id:sup.id,name:f.name,part_number:f.pn||null,brand:f.brand||null,category:f.category,specifications:f.specs||null}).select()))[0]
      try{await q(sb.from('inventory').insert({part_id:p.id,quantity:+f.qty,price:f.price?+f.price:null,condition:f.cond,status:f.status}))}
      catch(x){await sb.from('spare_parts').delete().eq('id',p.id);throw x}
      say('Part listed');form.reset()}catch(x:any){say(x.message,false)}}
  return <form onSubmit={go} className="bg-white rounded-xl p-4 grid md:grid-cols-2 gap-3"><L t="Part name"><I name="name" required/></L><L t="Part number"><I name="pn"/></L><L t="Brand / manufacturer"><I name="brand"/></L>
    <L t="Category"><Sel name="category" o={CATS}/></L><L t="Quantity"><I name="qty" type="number" min={0} required/></L><L t="Price ₹"><I name="price" type="number" min={0}/></L>
    <L t="Condition"><Sel name="cond" o={['new','used','refurbished']}/></L><L t="Status"><Sel name="status" o={[['available','Available'],['limited','Limited Stock'],['reserved','Reserved'],['out_of_stock','Out of Stock']]}/></L>
    <div className="md:col-span-2"><L t="Specifications"><textarea name="specs" className="border rounded-lg p-2 w-full"/></L></div><Btn>Add listing</Btn></form>
}

function Notif({say}:any){
  const [d,load,e]=useQ(()=>q(sb.from('notifications').select('*').order('created_at',{ascending:false}).limit(50)),[])
  const read=async(id:string)=>{try{await q(sb.from('notifications').update({read:true}).eq('id',id));load()}catch(x:any){say(x.message,false)}}
  return <div className="space-y-2"><Load d={d}/><Err e={e}/>{d?.length===0&&<p>Nothing yet.</p>}{d?.map((n:any)=><C key={n.id}><div className={n.read?'opacity-60':''}><b>{n.title}</b><p className="text-sm">{n.body}</p></div>{!n.read&&<button className="text-brand text-sm" onClick={()=>read(n.id)}>Mark read</button>}</C>)}</div>
}

function Dash({role}:any){
  const cnt=(t:string,f?:(x:any)=>any)=>q(f?f(sb.from(t).select('*',{count:'exact',head:true})):sb.from(t).select('*',{count:'exact',head:true}))
  const [d,,e]=useQ(async()=>({parts:await cnt('inventory',x=>x.gt('quantity',0)),req:await cnt('part_requests',x=>x.not('status','in','(fulfilled,cancelled)')),sup:await cnt('suppliers'),
    recent:await q(sb.from('part_requests').select('part_name,status,created_at').order('created_at',{ascending:false}).limit(5))}),[])
  if(!d)return <><Load d={d}/><Err e={e}/></>
  return <div className="space-y-3"><div className="grid grid-cols-2 md:grid-cols-3 gap-3">{[['Available listings',d.parts],['Active requests',d.req],['Registered suppliers',d.sup]].map(([k,v])=><C key={k as string}><div className="text-3xl font-bold text-navy">{v}</div><div className="text-sm">{k}</div></C>)}</div>
    <C><b>Recent activity</b>{d.recent.length===0&&<p className="text-sm">No requests yet.</p>}{d.recent.map((r:any,i:number)=><div key={i} className="text-sm">{r.part_name} · {STAT[r.status]} · {new Date(r.created_at).toLocaleDateString()}</div>)}</C>
    <Err e={e}/>{role==='factory'&&<p className="text-sm text-slate-500">Tip: use Find parts or post an urgent request.</p>}</div>
}

function Admin({say}:any){
  const [hrs,setHrs]=useState(4)
  const [d,load,e]=useQ(async()=>({users:await q(sb.from('profiles').select('*')),sups:await q(sb.from('suppliers').select('*')),parts:await q(sb.from('spare_parts').select('id,name,flagged,suppliers(name)').limit(200)),
    reqs:await q(sb.from('part_requests').select('status,created_at,fulfilled_at')),enq:await q(sb.from('enquiries').select('created_at,replied_at')),ms:await q(sb.from('matches').select('created_at,request_id,part_requests(created_at)').limit(500)),fac:await cnt()}),[])
  async function cnt(){return q(sb.from('factories').select('*',{count:'exact',head:true}))}
  const tog=async(t:string,id:string,v:any)=>{try{await q(sb.from(t).update(v).eq('id',id));say('Updated');load()}catch(x:any){say(x.message,false)}}
  if(!d)return <><Load d={d}/><Err e={e}/></>
  const avg=(a:number[])=>a.length?(a.reduce((x,y)=>x+y,0)/a.length):null
  const resp=avg(d.enq.filter((x:any)=>x.replied_at).map((x:any)=>(+new Date(x.replied_at)-+new Date(x.created_at))/36e5))
  const find=avg(d.ms.filter((m:any)=>m.part_requests).map((m:any)=>(+new Date(m.created_at)-+new Date(m.part_requests.created_at))/1000))
  const ful=d.reqs.filter((r:any)=>r.status==='fulfilled').length
  return <div className="space-y-4"><Err e={e}/><C><b>Analytics</b><div className="grid md:grid-cols-2 gap-1 text-sm mt-2">
    <span>MEASURED: participating factories {d.fac}</span><span>MEASURED: matches generated {d.ms.length}</span><span>MEASURED: fulfilled requests {ful}</span>
    <span>MEASURED: avg time to first match {find==null?'no data':`${find.toFixed(1)} s`}</span><span>MEASURED: avg supplier response {resp==null?'no data':`${resp.toFixed(1)} h`}</span>
    <span>ESTIMATE: downtime avoided {ful*hrs} h (assumes <input className="w-14 border rounded px-1" type="number" value={hrs} onChange={e=>setHrs(+e.target.value)}/> h saved per fulfilled request)</span></div></C>
    <C><b>Users ({d.users.length})</b>{d.users.map((u:any)=><div key={u.id} className="text-sm">{u.full_name||u.id.slice(0,8)} · {u.role}</div>)}</C>
    <C><b>Suppliers</b>{d.sups.map((s:any)=><div key={s.id} className="text-sm flex justify-between"><span>{s.name} ({s.area})</span><button className="text-brand" onClick={()=>tog('suppliers',s.id,{verified:!s.verified})}>{s.verified?'Unverify':'Verify'}</button></div>)}</C>
    <C><b>Listings</b>{d.parts.map((p:any)=><div key={p.id} className="text-sm flex justify-between"><span>{p.name} · {p.suppliers?.name}</span><button className="text-red-600" onClick={()=>tog('spare_parts',p.id,{flagged:!p.flagged})}>{p.flagged?'Unflag':'Flag'}</button></div>)}</C></div>
}

export default function App(){
  const [user,setUser]=useState<any>(undefined),[prof,setProf]=useState<any>(null),[org,setOrg]=useState<any>(null),[pg,setPg]=useState('dash'),[toast,setToast]=useState<any>(null)
  const say=(m:string,ok=true)=>{setToast({m,ok});setTimeout(()=>setToast(null),4000)}
  useEffect(()=>{sb.auth.getSession().then(({data})=>setUser(data.session?.user??null));const {data}=sb.auth.onAuthStateChange((_,s)=>setUser(s?.user??null));return()=>data.subscription.unsubscribe()},[])
  useEffect(()=>{if(!user){setProf(null);setOrg(null);return}
    (async()=>{try{const p=(await q(sb.from('profiles').select('*').eq('id',user.id)))[0];setProf(p);if(p.role==='admin')return
      const t=p.role==='supplier'?'suppliers':'factories',md=user.user_metadata
      let o=(await q(sb.from(t).select('*').eq('owner_id',user.id)))[0]
      if(!o)o=(await q(sb.from(t).insert({owner_id:user.id,name:md.org||'My organisation',area:md.area||AREAS[0]}).select()))[0]
      setOrg(o)}catch(x:any){say(x.message,false)}})()},[user])
  if(user===undefined)return <p className="p-6">Loading...</p>
  const toastEl=toast&&<div className={`fixed bottom-20 md:bottom-4 right-4 left-4 md:left-auto z-50 rounded-lg px-4 py-3 text-white ${toast.ok?'bg-teal':'bg-red-600'}`}>{toast.m}</div>
  if(!user)return <>{<Auth say={say}/>}{toastEl}</>
  if(!prof||(prof.role!=='admin'&&!org))return <p className="p-6">Loading profile...</p>
  const role=prof.role as string,D=['dash','Dashboard',LayoutDashboard],N=['notif','Alerts',Bell]
  const nav:any={factory:[D,['find','Find parts',Search],['request','Urgent request',Plus],['track','Tracking',ClipboardList],['enq','Enquiries',MessageCircle],N],
    supplier:[D,['inv','Inventory',Package],['add','Add part',Plus],['reqs','Requests',ClipboardList],['enq','Enquiries',MessageCircle],N],admin:[D,['admin','Admin',Shield],['find','Find parts',Search],N]}
  const page=()=>{switch(pg){
    case'find':return <Find uid={user.id} area={org?.area} say={say}/>;case'request':return <Request uid={user.id} fac={org} say={say}/>;case'track':return <Track say={say}/>
    case'inv':return <Inv sup={org} say={say}/>;case'add':return <Add sup={org} say={say}/>;case'reqs':return <Reqs/>;case'enq':return <Enq role={role} say={say}/>
    case'notif':return <Notif say={say}/>;case'admin':return <Admin say={say}/>;default:return <Dash role={role}/>}}
  return <div className="min-h-screen md:flex"><aside className="hidden md:flex flex-col w-56 bg-navy text-white p-4 gap-1"><b className="text-xl mb-4">PartBridge</b>
    {nav[role].map(([k,l,Ic]:any)=><button key={k} onClick={()=>setPg(k)} className={`flex gap-2 items-center rounded px-3 py-2 text-left ${pg===k?'bg-brand':''}`}><Ic size={16}/>{l}</button>)}
    <button className="mt-auto flex gap-2 items-center px-3 py-2" onClick={()=>sb.auth.signOut()}><LogOut size={16}/>Log out</button></aside>
    <main className="flex-1 p-4 pb-24 md:pb-4 max-w-4xl"><div className="flex justify-between mb-3"><h2 className="text-xl font-bold text-navy">{nav[role].find((n:any)=>n[0]===pg)?.[1]}</h2><span className="text-sm text-slate-500">{org?.name||'Administrator'} · {role}</span></div>{page()}</main>
    <nav className="md:hidden fixed bottom-0 inset-x-0 bg-navy text-white flex overflow-x-auto">{nav[role].map(([k,l,Ic]:any)=><button key={k} onClick={()=>setPg(k)} className={`flex-1 min-w-[64px] py-2 text-[10px] grid place-items-center ${pg===k?'bg-brand':''}`}><Ic size={18}/>{l}</button>)}
      <button className="flex-1 min-w-[64px] py-2 text-[10px] grid place-items-center" onClick={()=>sb.auth.signOut()}><LogOut size={18}/>Out</button></nav>{toastEl}</div>
}
