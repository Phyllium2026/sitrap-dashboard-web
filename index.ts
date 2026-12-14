import {execute,ROLES,NURSERIES} from './model.mjs'
const url=Deno.env.get('SUPABASE_URL')!,key=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
const headers={'access-control-allow-origin':'*','access-control-allow-headers':'content-type, authorization, apikey','cache-control':'no-store'}
const reply=(obj:unknown,status=200)=>Response.json(obj,{status,headers})
async function call(route:string,method='GET',data?:any,token=key){
 const r=await fetch(url+route,{method,headers:{apikey:key,Authorization:'Bearer '+token,'Content-Type':'application/json',Prefer:'return=representation'},body:data?JSON.stringify(data):undefined})
 const v=await r.json();if(!r.ok)throw Error(route==='/auth/v1/user'?'Sesión vencida. Vuelva a ingresar.':route.includes('admin/users')?'El correo ya está registrado o la contraseña no es válida. Consulte al administrador.':v.message?.includes('Revision')?'Inventario actualizado por otra persona. Vuelva a abrir la operación.':'No se pudo completar la solicitud. Revise los datos o vuelva a intentar.');return v
}
const db=(p:string,m?:string,d?:any)=>call('/rest/v1/'+p,m,d)
const hash=async(s:string)=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s)))).map(n=>n.toString(16).padStart(2,'0')).join('')
const norm=(x:any)=>encodeURIComponent(String(x||'').trim().toLowerCase())
Deno.serve(async req=>{
 if(req.method==='OPTIONS')return new Response('ok',{headers})
 try{
 if(req.method!=='POST')return reply({error:'Método inválido'},405)
 const b=await req.json()
 if(b.action==='activate'){
 if(!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(b.email)||!b.code||b.password?.length<12||typeof b.password!=='string')throw Error('Indique correo, clave de activación y contraseña de al menos 12 caracteres.')
 const digest=await hash(b.code.trim())
 const [e]=await db('equipo?activacion=eq.'+digest+'&activo=eq.true&usuario=is.null')
 if(!e||e.email!==b.email.trim().toLowerCase()||Date.parse(e.vence)<Date.now())throw Error('Clave inválida, vencida o ya utilizada.')
 const u=await call('/auth/v1/admin/users','POST',{email:e.email,password:b.password,email_confirm:true})
 const a=await db('equipo?activacion=eq.'+digest+'&usuario=is.null&activo=eq.true','PATCH',{usuario:u.id,activacion:null,vence:null})
 if(!a.length)throw Error('Activación cancelada. Consulte al administrador.')
 return reply({ok:true})
 }
 const token=req.headers.get('authorization')?.replace(/^Bearer /,'')
 if(!token)return reply({error:'Ingrese a SITRAP'},401)
 const user=await call('/auth/v1/user','GET',undefined,token)
 const [e]=await db('equipo?usuario=eq.'+user.id+'&activo=eq.true')
 if(!e)return reply({error:'Cuenta sin autorización activa.'},403)
 const actor={id:user.id,name:e.nombre,role:e.rol,nursery:e.vivero,admin:e.administrador}
 if(b.action==='team'||b.action==='invite'||b.action==='toggle'){
 if(!actor.admin)throw Error('Solo administración.')
 const fields='email,nombre,rol,vivero,activo,usuario,administrador'
 if(b.action==='team')return reply(await db('equipo?select='+fields+'&order=nombre'))
 const email=String(b.email).trim().toLowerCase()
 if(!/^[a-z0-9._+-]+@[a-z0-9.-]+\.[a-z]{2,}$/.test(email)||email===e.email)throw Error('Revise el correo.')
 const [old]=await db('equipo?email=eq.'+norm(email))
 if(old?.administrador)throw Error('Cuenta protegida.')
 let code
 if(b.action==='invite'){
 if(!ROLES.includes(b.role)||!Object.hasOwn(NURSERIES,b.nursery)||!b.name?.trim()||old?.usuario)throw Error('Revise los datos. Las cuentas activadas no pueden volver a crearse.')
 code=crypto.randomUUID()
 const row={nombre:b.name.trim(),rol:b.role,vivero:b.nursery,email,activo:true,activacion:await hash(code),vence:new Date(Date.now()+7*86400000).toISOString()}
 if(old)await db('equipo?email=eq.'+norm(email)+'&usuario=is.null','PATCH',row);else await db('equipo','POST',row)
 }else if(old)await db('equipo?email=eq.'+norm(email),'PATCH',{activo:!old.activo})
 await db('accesos','POST',{responsable:user.id,detalle:{email,accion:b.action,rol:b.role,vivero:b.nursery,antes:old?.activo}})
 return reply({ok:true,code})
 }
 if(b.action==='revision')return reply({revision:(await db('inventario?select=revision'))[0].revision,actor})
 if(b.action==='evidence'){
 if(!Number.isSafeInteger(b.rev))throw Error('Registro inválido')
 return reply((await db('movimientos?select=evidencia&revision=eq.'+b.rev))[0]?.evidencia||{})
 }
 const [{estado:s}]=await db('inventario?id=eq.1')
 if(b.action==='read')return reply({state:s,actor})
 if(b.action!=='write'||!b.cmd||!/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(b.cmd.id))throw Error('Operación inválida')
 if(s.events.some((ev:any)=>ev.commandId===b.cmd.id))return reply({state:s,actor})
 if(s.revision!==b.rev)return reply({error:'Hay cambios de otro usuario. Actualice y revise los saldos antes de confirmar.',conflict:true},409)
 const d=b.cmd.data
 if(d.photos&&(!Array.isArray(d.photos)||d.photos.some((p:any)=>typeof p!=='string'||!/^data:image\/jpeg;base64,[a-zA-Z0-9+/=]+$/.test(p))))throw Error('Fotografía inválida')
 if(d.signature&&!/^data:image\/png;base64,[a-zA-Z0-9+/=]+$/.test(d.signature))throw Error('Firma inválida')
 if(JSON.stringify(d).length>3500000)throw Error('Reduzca el número de fotografías.')
 if(!['registerLot','catalog','location','enableQuarantine','move','quality','container','loss','adjust','block','unblock','order','approveDonation','allocate','releaseAllocation','reschedule','releaseReservation','shortageReview','shortageResolve','dispatch','transfer','receive','inspect','returnOrigin','treatment','releaseQuarantine','returnReceive','returnInspect','returnCollect'].includes(b.cmd.type))throw Error('Operación desconocida')
 const next=execute(s,b.cmd,actor),ev=next.events.at(-1)
 ev.userId=user.id;ev.revision=next.revision;ev.nursery=actor.nursery
 const proof={photos:d.photos||[],signature:d.signature||null}
 delete ev.payload.photos;delete ev.payload.signature
 if(b.cmd.type==='dispatch'){const t=next.dispatches.at(-1);delete t.signature;t.revision=next.revision}
 await db('rpc/registrar','POST',{p_rev:s.revision,p_usuario:user.id,p_rol:actor.role,p_vivero:actor.nursery,p_estado:next,p_evento:ev,p_evidencia:proof})
 return reply({state:next,actor})
 }catch(err){return reply({error:err instanceof Error?err.message:'No se pudo registrar.'},400)}
})
