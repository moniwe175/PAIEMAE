import React,{useState} from 'react'
import { Camera, FileText, ShieldCheck } from 'lucide-react'
import { nomes,equipe,eventos,registrar,hoje,selo,resumo,saldo,dataBR } from './fluxo.mjs'
import { Caixa } from './ui'

const titulos={...nomes,pre:'Pré-atendimento',mudanca:'Mudança de saúde',excecao:'Exceção autorizada',inicio:'Atendimento iniciado',sessao:'Sessão realizada',foto:'Imagem clínica',aditivo:'Adendo',parametros:'Controle de sessão de laser'}
function lerImagem(arquivo){
  if(!['image/jpeg','image/png','image/webp'].includes(arquivo.type)||arquivo.size>5000000)throw Error('Use JPG, PNG ou WebP de até 5 MB.')
  return new Promise((resolve,reject)=>{
    const r=new FileReader()
    r.onload=()=>resolve(r.result)
    r.onerror=()=>reject(Error('Falha ao abrir imagem.'))
    r.readAsDataURL(arquivo)
  })
}
function Foto({ctx,visitas,sair}){
  const [erro,set]=useState('')
  const [busy,esperar]=useState(false)
  return <Caixa titulo="Anexar imagem de teste" sair={sair}>
    <form className="vform" onSubmit={async e=>{
      e.preventDefault()
      const f=Object.fromEntries(new FormData(e.target))
      try{
        esperar(true)
        const imagem=await lerImagem(f.imagem)
        const a=visitas.find(a=>a.id===f.visita)
        await ctx.gravar(d=>registrar(d,a,'foto',ctx.autor,{imagem,nota:f.nota,momento:f.momento,dia:f.dia}),sair,'Foto adicionada.')
      }catch(err){set(err.message)}finally{esperar(false)}
    }}>
      <label>Visita<select name="visita">{visitas.map(a=><option key={a.id} value={a.id}>{dataBR(a.dia)} · {ctx.s.servicos[a.sid].nome} · {a.prof}</option>)}</select></label>
      <div className="duo"><label>Momento<select name="momento"><option>Antes</option><option>Depois</option></select></label>
      <label>Data da foto<input name="dia" required type="date" defaultValue={hoje()} max={hoje()}/></label></div>
      <label>Imagem<input type="file" accept="image/jpeg,image/png,image/webp" required name="imagem"/></label>
      <label>Região e enquadramento<input name="nota" required/></label>
      <label className="check"><input required type="checkbox"/>Estou usando uma imagem fictícia para validação.</label>
      {erro&&<p role="alert">{erro}</p>}<button disabled={busy} className="principal">Anexar</button>
    </form></Caixa>
}
function Comparar({fotos,momento}){
  const [id,set]=useState('')
  const item=fotos.find(f=>f.id===id)||fotos.find(f=>f.momento===momento)
  return <div><label>{momento}<select value={item?.id||''} onChange={e=>set(e.target.value)}>
    {!item&&<option value="">Escolha uma imagem</option>}
    {fotos.map(f=><option value={f.id} key={f.id}>{f.momento} · {dataBR(f.dia)} · {f.nota}</option>)}</select></label>
    {item?<img className="foto" src={item.imagem} alt={item.nota}/>:<p className="vazio">Sem foto</p>}</div>
}

function Conferir({ctx,item,sair}){
  const [check,set]=useState('')
  const {s,autor,gravar}=ctx
  const anterior=s.hist.find(r=>r.id===item.anterior)
  return <Caixa titulo={item.tipo==='assinatura'?'Assinatura · '+nomes[item.documento]:titulos[item.tipo]} sair={sair}>
    <p>{item.autor} · {new Date(item.quando).toLocaleString('pt-BR')}</p>
    {item.demo&&<p className="nota">Exemplo de histórico. Sem ficha ou assinatura real.</p>}
    {item.respostas&&Object.entries(item.respostas).map(([k,v])=><p key={k}><b>{k}</b> · {v}</p>)}
    <p>{item.nota||item.motivo}</p>
    {item.assinatura&&<img className="assinada" src={item.assinatura} alt="Assinatura"/>}
    {item.rascunho&&<img className="assinada" src={item.rascunho.assinaturas.paciente||item.rascunho.assinaturas.cliente} alt="Assinatura pelo link"/>}
    {item.origem&&<p>Documento assinado pelo link e conferido por {item.autor}.</p>}
    {item.tipo==='foto'&&<img className="foto" src={item.imagem} alt={item.nota}/>}
    {anterior&&<><h3>Alterações da versão anterior</h3>{item.diferencas?.length?item.diferencas.map(k=><p key={k}>{k} · {resumo(anterior.item||{})[k]||'—'} → {resumo(item.item)[k]||'—'}</p>):<p>Respostas mantidas.</p>}</>}
    {item.documentos?.map(d=><p key={d.tipo}>{nomes[d.tipo]} · {d.status}</p>)}
    <div className="nota"><small>Resumo SHA-256 deste registro local</small><code>{item.hash}</code>
      <button onClick={async()=>set(await selo(item)===item.hash?'Resumo confere':'Resumo divergente')}><ShieldCheck/>Conferir registro</button>{check}</div>
    <form className="vform" onSubmit={e=>{e.preventDefault();const nota=e.target.elements.nota.value
      gravar(d=>registrar(d,s.agenda.find(a=>a.id===item.aid),'aditivo',autor,{nota,ref:item.id}),sair,'Adendo registrado.') }}>
      {item.aid&&<><label>Acrescentar adendo sem alterar o original<textarea required name="nota"/></label><button>Salvar adendo</button></>}
    </form></Caixa>
}
export default function Prontuario({ctx}){
  const {s,pid,selecionarPessoa,autor,abrir}=ctx
  const [sid,serv]=useState(''),[prof,pro]=useState(''),[modal,set]=useState(null)
  const visitas=s.agenda.filter(a=>a.pid===pid&&(autor==='Evelyn'||autor===a.prof))
  const todos=eventos(s,pid).filter(r=>autor==='Evelyn'||r.prof===autor||r.tipo==='pre'&&visitas.some(v=>v.dia===r.grupo.split('_')[1]))
  const lista=todos.filter(r=>(!sid||r.sid===sid||r.servicos?.includes(sid))&&(!prof||r.prof===prof))
  const fotos=lista.filter(e=>e.tipo==='foto')
  return <>
    <div className="linha topo"><h1>Prontuário</h1><button disabled={!visitas.length} onClick={()=>set('foto')}><Camera/>Adicionar foto</button></div>
    <div className="painel ferramentas acoes">
      <label>Paciente<select value={pid} onChange={e=>{selecionarPessoa(e.target.value);serv('');pro('')}}>{s.pacientes.map(p=><option key={p.id} value={p.id}>{p.nome}</option>)}</select></label>
      <label>Serviço<select value={sid} onChange={e=>serv(e.target.value)}><option value="">Todos</option>{Object.entries(s.servicos).map(([k,v])=><option key={k} value={k}>{v.nome}</option>)}</select></label>
      <label>Profissional<select value={prof} onChange={e=>pro(e.target.value)}><option value="">Toda a equipe</option>{equipe.map(n=><option key={n}>{n}</option>)}</select></label>
    </div>
    <div className="colunas"><section className="painel">
      <div className="linha"><h2>Histórico</h2><small>{lista.length} registros</small></div>
      {lista.map(r=><article className="evento" key={r.id}>
        <small>{dataBR(r.dia)} · {s.servicos[r.sid]?.nome} · {r.autor}</small>
        <b>{r.tipo==='assinatura'?'Assinatura do paciente · '+nomes[r.documento]:titulos[r.tipo]} {r.versao?' · v'+r.versao:''} {r.demo?' · Exemplo':''}</b>
        <p>{r.nota||r.motivo}</p>
        {r.ref&&<small>Adendo a {titulos[s.hist.find(t=>t.id===r.ref)?.tipo]}</small>}
        <div className="acoes">
          {r.item&&<button onClick={()=>abrir(s.agenda.find(a=>a.id===r.aid),r.tipo==='parametros'?'laser':r.tipo,r)}><FileText/>Abrir registro</button>}
          <button onClick={()=>set(r)}>Detalhes</button></div>
      </article>)}
      {!lista.length&&<p className="vazio">Nenhum registro neste filtro.</p>}
    </section><aside>
      <section className="painel"><h2>Resumo do histórico</h2>
        <p>{lista.filter(r=>r.tipo==='sessao').length} sessões realizadas · {fotos.length} imagens</p>
        {s.pacotes.filter(p=>p.pid===pid&&(!sid||p.sid===sid)).map(p=><p key={p.id}>{s.servicos[p.sid].nome} · {saldo(s,p)} de {p.total} disponíveis</p>)}
      </section>
      <section className="painel"><h2>Comparar imagens</h2><p>Filtre o serviço e selecione duas fotos.</p>
        <div className="duo"><Comparar fotos={fotos} momento="Antes"/><Comparar fotos={fotos} momento="Depois"/></div></section>
    </aside></div>
    {modal==='foto'?<Foto ctx={ctx} visitas={visitas} sair={()=>set(null)}/>:modal&&<Conferir ctx={ctx} item={modal} sair={()=>set(null)}/>}
  </>
}
