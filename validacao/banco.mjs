import { iniciar, automatizar, selo } from './fluxo.mjs'

const canal = new BroadcastChannel('evelyn-validacao-v1')
const db = new Promise((resolve,reject)=>{
  const req=indexedDB.open('evelyn-validacao-v1',1)
  req.onupgradeneeded=()=>req.result.createObjectStore('teste')
  req.onsuccess=()=>resolve(req.result)
  req.onerror=()=>reject(req.error)
})

export async function ler() {
  const base=await db
  return new Promise((resolve,reject)=>{
    const r=base.transaction('teste').objectStore('teste').get(1)
    r.onsuccess=()=>resolve(r.result)
    r.onerror=()=>reject(r.error)
  })
}

export async function alterar(atual, aplicar) {
  const copia=atual?structuredClone(atual):iniciar()
  aplicar?.(copia)
  automatizar(copia)
  for(const evento of copia.hist)if(!evento.hash)evento.hash=await selo(evento)
  const base=await db
  return new Promise((resolve,reject)=>{
    const tx=base.transaction('teste','readwrite')
    const store=tx.objectStore('teste')
    const r=store.get(1)
    let conflito=false
    r.onsuccess=()=>{
      if(r.result?.rev!==atual?.rev){conflito=true;tx.abort();return}
      copia.rev=crypto.randomUUID()
      store.put(copia,1)
    }
    tx.onabort=()=>reject(Error(conflito?'Houve uma alteração em outra aba. Atualize e confira os dados.':'Falha ao salvar neste navegador.'))
    tx.oncomplete=()=>{canal.postMessage(copia.rev);resolve(copia)}
  })
}

export async function carregar(){
  const salvo=await ler()
  if(salvo)return salvo
  try{return await alterar(null)}catch(e){return await ler() || Promise.reject(e)}
}
export function observar(fn){
  canal.onmessage=()=>ler().then(fn)
  return ()=>{canal.onmessage=null}
}
