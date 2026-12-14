const base='https://psqfnrvzupcapoetobse.supabase.co',apikey='sb_publishable_r6VGMnZxvrM2Fg_z356ZUg_BE1tj7yN'
let session=JSON.parse(sessionStorage.getItem('sitrap-session')||'null'),refresh
export const signed=()=>!!session
async function auth(body,grant){
 const res=await fetch(base+'/auth/v1/token?grant_type='+grant,{method:'POST',headers:{apikey,'Content-Type':'application/json'},body:JSON.stringify(body)})
 if(!res.ok)throw Error('Acceso no válido. Revise su correo y contraseña o vuelva a ingresar.')
 session=await res.json();sessionStorage.setItem('sitrap-session',JSON.stringify(session))
}
export async function login(email,password){await auth({email,password},'password')}
export function logout(){if(session)fetch(base+'/auth/v1/logout?scope=local',{method:'POST',headers:{apikey,Authorization:'Bearer '+session.access_token},keepalive:true}).catch(()=>{});sessionStorage.clear();location.replace('./')}
export async function api(action,values={}){
 if(action!=='activate'&&session&&session.expires_at*1000<Date.now()+60000){refresh??=auth({refresh_token:session.refresh_token},'refresh_token').finally(()=>refresh=null);await refresh}
 const res=await fetch(base+'/functions/v1/operaciones',{method:'POST',headers:{apikey,'Content-Type':'application/json',...(session?{Authorization:'Bearer '+session.access_token}:{})},body:JSON.stringify({...values,action})})
 const out=await res.json()
 if(!res.ok||out.error)throw Error(out.error||out.message||'Conexión no disponible.')
 return out
}
export async function loadSession(){const r=await api('read');sessionStorage.setItem('sitrap-last',JSON.stringify(r));return r}
export function last(){return JSON.parse(sessionStorage.getItem('sitrap-last')||'null')}
export const pending=id=>JSON.parse(localStorage.getItem('sitrap-pending-'+id)||'null')
export function draft(id,obj){if(obj)localStorage.setItem('sitrap-pending-'+id,JSON.stringify(obj));else localStorage.removeItem('sitrap-pending-'+id)}
export async function submit(actor,cmd,rev){
 const result=await api('write',{cmd,rev})
 try{sessionStorage.setItem('sitrap-last',JSON.stringify(result))}catch{}
 return result.state
}
