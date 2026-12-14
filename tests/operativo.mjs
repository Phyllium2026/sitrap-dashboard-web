import assert from 'node:assert/strict'
import {emptyState,execute,total,freeFor,coverage,catalog,ticketText} from '../operativo/model.mjs'
let s=emptyState()
const sup={role:'Supervisor de Vivero',name:'Vivero',nursery:'VMA'},ito={...sup,role:'Supervisor ITO'}
function go(type,data,a=sup,id=crypto.randomUUID()){s=execute(s,{type,data,id},a);return id}
const sp='Vachellia caven',free=()=>freeFor(s,sp,'C1','VMA')
for(let key of ['species','origins','containers']){const c=catalog(s,key);assert.equal(c.length,new Set(c.map(x=>x.code.toUpperCase())).size)}
assert.equal(total(s),0)
go('location',{name:'01',sector:'Norte',kind:'Mesón',nursery:'VMA'})
const location=s.locations[0].id
go('location',{name:'R1',sector:'Aislado',kind:'Custodia',nursery:'VMA'})
const lot={registrationKind:'existing',speciesId:'101',provenanceId:'202',containerId:'16',collectionDate:'2025-12',sowing:'2026-03',origin:'VMA',qty:3500,quality:'C1',location}
const id=go('registerLot',lot);go('registerLot',lot,sup,id);assert.equal(total(s),3500);assert.equal(s.lots[0].code,'VCA-MAU-1225--VCA-MAU-0326-P-C1')
const order=(reference,qty,species=sp)=>go('order',{reference,company:'Empresa',contract:'123',approval:'Acta',nursery:'VMA',date:'2026-12-15',kind:'eecc',lines:[{species,qty,quality:'C1',project:'P',use:'Replante',commitment:'A'}]})
order('01',1000);order('02',3000);order('03',100,'Adesmia confusa')
const cov=i=>coverage(s,s.orders[i],s.orders[i].lines[0])
assert.deepEqual(cov(0),{covered:1000,missing:0});assert.equal(cov(1).missing,500);assert.equal(cov(2).missing,100);assert.equal(free(),0)
const allocate=(i,qty)=>go('allocate',{order:s.orders[i].id,line:s.orders[i].lines[0].id,position:s.positions[0].id,qty})
assert.throws(()=>allocate(1,2501));allocate(0,1000)
const d={order:s.orders[0].id,items:[{allocation:s.orders[0].allocations[0].id,qty:1000}],driver:'Z',receiver:'A',job:'J',plate:'AB',signed:true,signature:'data:image/png;base64,AA=='}
assert.throws(()=>go('dispatch',{...d,signed:false}));go('dispatch',d);assert.equal(total(s),2500);assert.equal(cov(1).missing,500)
const t=s.dispatches[0];assert.ok(!ticketText(t,s).includes('Proyecto'));assert.ok(ticketText(t,s,'VMA').includes('COPIA VMA'))
go('returnReceive',{dispatch:t.id,detail:0,qty:100,location:s.locations[1].id,reason:'Prueba'});assert.equal(total(s),2500)
const ev={reason:'Revisión',photos:['test']}
go('returnInspect',{return:s.returns[0].id,c1:80,c2:10,c3:10,location,...ev},ito)
assert.equal(total(s),2590);assert.equal(cov(1).missing,420)
go('registerLot',{...lot,registrationKind:'new',quality:'C3',qty:1000})
const q={position:s.positions.at(-1).id,qty:700,quality:'C1',...ev}
assert.throws(()=>go('quality',q));go('quality',q,ito);assert.equal(total(s),3590);assert.equal(free(),280)
assert.throws(()=>go('registerLot',{...lot,collectionDate:''}));go('registerLot',{...lot,collectionDate:'',unknown:'on',unknownReason:'Extraviada',unknownId:'REF01',qty:10})
assert.throws(()=>go('catalog',{key:'species',name:'Espino',code:'ZXY'},ito))
go('catalog',{key:'species',name:'Especie adicional',code:'ZXY'},ito)
assert.equal(catalog(s,'species').length,102)
console.log('OK · agrupación, duplicado, roles, reservas, faltantes, firma, custodia, calidad, catálogos y colecta sin fecha')
