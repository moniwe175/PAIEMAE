import React,{useState} from 'react'
import { CalendarPlus, ChevronRight, ArrowLeft, ArrowRight, FileCheck2, Send, LockKeyhole, CheckCircle2 } from 'lucide-react'
import {hoje,somar,dataBR,equipe,nomes,uid,convite,situacao,impedimento,saldo,requisitos,registrar,encerrar,eventos,gerar,hora,grupo,faltantes} from './fluxo.mjs'
import Assinatura from '../src/components/anamnese/AssinaturaLocal'
import { resumoPendencias } from './fluxo.mjs'
import { Revisao } from './Termos'
import { Caixa, Paciente, tag, LinkPaciente } from './ui'

export function Novo({s,dia,gravar,sair,selecionar}) {
  const [pid,pessoa]=useState(s.pacientes[0].id)
  const [sid,serv]=useState(Object.keys(s.servicos)[0])
  const [pacote,setPacote]=useState('')
  const [data,setData]=useState(dia)
  function criar(e){
    e.preventDefault()
    const f=Object.fromEntries(new FormData(e.target))
    const id=uid()
    const pessoaId=pid || uid()
    gravar(d=>{
      if(!pid){
        if(!f.nome.trim())throw Error('Informe o nome de teste.')
        d.pacientes.push({id:pessoaId,nome:f.nome.trim(),telefone:f.tel,avisos:!!f.avisos,nascimento:f.nasc})
      }
      if(d.agenda.some(a=>a.dia===data&&a.hora===f.hora&&a.prof===f.prof))throw Error('Esse horário já tem um atendimento para a profissional.')
      let pack=pacote
      if(pack==='novo'){
        pack=uid()
        d.pacotes.push({id:pack,pid:pessoaId,sid,total:Number(f.total),usadas:0})
      }
      d.agenda.push({id,pid:pessoaId,sid,dia:data,hora:f.hora,prof:f.prof,pack,estado:'Agendado'})
    },()=>{selecionar(data,id);sair()})
  }
  return <Caixa titulo="Novo agendamento" sair={sair}><form onSubmit={criar} className="vform">
    <label>Paciente<select value={pid} onChange={e=>{pessoa(e.target.value);setPacote('')}}>
      {s.pacientes.map(p=><option key={p.id} value={p.id}>{p.nome}</option>)}<option value="">+ Cadastrar paciente fictício</option>
    </select></label>
    {!pid&&<><label>Nome fictício<input required name="nome"/></label><div className="duo">
      <label>Telefone de teste<input name="tel"/></label><label>Nascimento<input type="date" name="nasc" max={hoje()}/></label></div>
      <label className="check"><input type="checkbox" name="avisos" defaultChecked/>Permitir avisos simulados</label></>}
    <div className="duo"><label>Data<input required type="date" min={hoje()} value={data} onChange={e=>setData(e.target.value)}/></label>
    <label>Hora<input type="time" name="hora" required defaultValue="15:00"/></label></div>
    <label>Serviço<select value={sid} onChange={e=>{serv(e.target.value);setPacote('')}}>
      {Object.entries(s.servicos).map(([k,v])=><option value={k} key={k}>{v.nome}</option>)}</select></label>
    <label>Profissional<select name="prof">{equipe.map(n=><option key={n}>{n}</option>)}</select></label>
    <label>Vínculo<select value={pacote} onChange={e=>setPacote(e.target.value)}>
      <option value="">Avulso</option>{s.pacotes.filter(p=>p.pid===pid&&p.sid===sid&&saldo(s,p)>0).map(p=><option key={p.id} value={p.id}>Pacote · {saldo(s,p)} de {p.total} restantes</option>)}
      <option value="novo">Novo pacote</option></select></label>
    {pacote==='novo'&&<label>Quantidade de sessões<input type="number" required min="1" max="200" name="total" defaultValue="10"/></label>}
    <button className="principal">Agendar</button></form></Caixa>
}

function Evolucao({ctx,a,sair}){
  const {s,autor,gravar}=ctx
  const [ass,set]=useState({})
  return <Caixa titulo="Finalizar sessão" sair={sair}>
    <p>{s.pacientes.find(p=>p.id===a.pid).nome} · {s.servicos[a.sid].nome} · {a.prof}</p>
    <form className="vform" onSubmit={e=>{e.preventDefault()
      const nota=e.target.elements.nota.value
      gravar(d=>encerrar(d,d.agenda.find(x=>x.id===a.id),autor,{nota,assinatura:ass.presenca}),sair,'Sessão registrada no prontuário.') }}>
    <label>Evolução da sessão<textarea name="nota" required rows={4} placeholder="Procedimento realizado, resposta e próximos cuidados"/></label>
    {s.servicos[a.sid].presenca&&<Assinatura campo="presenca" titulo="Assinatura de comparecimento" setAssinaturas={set}/>}
    {a.pack&&<p className="nota">Ao finalizar, será descontada uma sessão do pacote.</p>}
    <button className="principal">Confirmar finalização</button></form>
  </Caixa>
}

function Detalhe({ctx,a}){
  const {s,autor,recepcao,gravar,abrir,prontuario}=ctx
  const [modal,set]=useState('')
  const p=s.pacientes.find(p=>p.id===a.pid),srv=s.servicos[a.sid],pack=s.pacotes.find(b=>b.id===a.pack)
  const docs=requisitos(s,a),faltam=docs.filter(d=>d.status!=='Em dia')
  const link=convite(s,a), bloqueo=impedimento(s,a)
  const iniciado=a.estado==='Em atendimento',fim=a.estado==='Finalizado'
  const parametros=s.hist.find(r=>r.tipo==='parametros'&&r.aid===a.id)
  const pre=eventos(s,a.pid).find(e=>e.tipo==='pre'&&e.grupo===grupo(a))
  const mudar=(fn,msg)=>gravar(d=>fn(d,d.agenda.find(b=>b.id===a.id)),()=>set(''),msg)
  const pode=autor==='Evelyn'||autor===a.prof
  return <aside className="painel detalhe">
    <div className="linha"><Paciente p={p}/>{!recepcao&&<button className="link" onClick={()=>prontuario(p.id)}>Prontuário <ChevronRight/></button>}</div>
    <h2>{srv.nome}</h2><p>{dataBR(a.dia)} às {a.hora} · {a.prof}</p>
    {pack&&<div className="pacote"><div className="linha"><b>Pacote</b>{saldo(s,pack)} de {pack.total} disponíveis</div><progress max={pack.total} value={pack.total-saldo(s,pack)}/></div>}
    {fim?<div className="nota">Sessão concluída. Os registros desta visita estão no prontuário.</div>:<>
    <div className="linha"><h3>Documentos</h3><small>{docs.length-faltam.length} de {docs.length} em dia</small></div>
    {!docs.length&&<p>Sem exigências configuradas.</p>}
    {docs.map(r=><div key={r.tipo} className="exigencia"><div><b>{nomes[r.tipo]}</b>
      <small>{recepcao&&r.status!=='Em dia'?'Pendente':r.status}{r.fim?' · '+(r.status==='Vencida'?'venceu ':'renovar ')+dataBR(r.fim):''}</small></div>
      {pode?r.status==='Aguardando profissional'?<button onClick={()=>set(r.parcial)}>Conferir e assinar</button>:<button onClick={()=>abrir(a,r.tipo,r.status==='Em dia'?r.registro:null)}>{r.status==='Em dia'?'Ver':r.registro?'Atualizar':'Preencher'}</button>:tag(r.status==='Em dia'?'Pronto':'Pendente')}</div>)}
    {pode&&<button className="link" onClick={()=>set('mudanca')}>Registrar mudança de saúde</button>}
    <div className="separador"/>
    <div className="linha"><h3>Pré-atendimento</h3>{pre&&tag('Respondido')}</div>
    {link&&!link.respondido&&link.fim>Date.now()&&faltantes(s,a).length>0&&p.avisos?<LinkPaciente l={link}/>:<p>{pre?'Respostas recebidas. Confira as fichas exigidas.':!p.avisos?'Avisos desativados.':'Nenhum link em aberto.'}</p>}
    {p.avisos&&faltantes(s,a).length>0&&<button className="link" onClick={()=>mudar(d=>gerar(d,a,true),'Link local gerado.') }><Send/>{link?'Substituir link':'Gerar link único'}</button>}
    {pre&&pode&&<button className="link" onClick={()=>set('pre')}>Conferir respostas</button>}
    {pode&&a.dia>hoje()&&<p>O atendimento poderá começar na data agendada.</p>}
    {iniciado&&srv.laser&&pode&&<button onClick={()=>abrir(a,'laser',parametros,true)}>{parametros?'Ver parâmetros desta sessão':'Registrar parâmetros do laser'}</button>}
    {bloqueo?<div className="nota alerta"><LockKeyhole/>{bloqueo}</div>:<div className="nota ok"><CheckCircle2/>{faltam.length?'Exceção registrada':'Documentação em dia'}</div>}
    {bloqueo&&faltam.length>0&&!pack&&autor==='Evelyn'&&s.excecao&&<button className="link" onClick={()=>set('excecao')}>Liberar com justificativa</button>}
    {pode&&<button className="principal amplo" disabled={!!bloqueo||a.dia>hoje()} onClick={()=>iniciado?set('fim'):mudar((d,b)=>{if(impedimento(d,b))throw Error(impedimento(d,b));b.estado='Em atendimento';registrar(d,b,'inicio',autor)})}>{iniciado?'Finalizar sessão':'Iniciar atendimento'}<ArrowRight/></button>}
    {!pode&&<p>A profissional responsável ou Evelyn pode conduzir a sessão.</p>}
    </>}
    {modal==='fim'&&<Evolucao a={a} ctx={ctx} sair={()=>set('')}/>}
    {modal?.tipo==='assinatura'&&<Revisao ctx={ctx} a={a} parcial={modal} sair={()=>set('')}/>}
    {modal==='pre'&&<Caixa titulo="Respostas do dia" sair={()=>set('')}>{Object.entries(pre.respostas).map(([k,v])=><p key={k}><b>{k}</b> · {v}</p>)}</Caixa>}
    {['excecao','mudanca'].includes(modal)&&<Caixa titulo={modal==='excecao'?'Liberação excepcional':'Mudança de saúde'} sair={()=>set('')}>
      <p>{modal==='excecao'?'A justificativa e o responsável ficarão registrados. A liberação só vale para esta visita.':'Todas as anamneses anteriores desta pessoa serão marcadas para revisão.'}</p>
      <form className="vform" onSubmit={e=>{e.preventDefault();const motivo=e.target.elements.motivo.value.trim()
        mudar(d=>{if(!motivo)throw Error('Descreva o motivo.');registrar(d,a,modal,autor,{motivo,pendencias:resumoPendencias(faltam)})},'Registro adicionado.')}}>
        <label>Motivo<textarea name="motivo" required rows="3"/></label><button className="principal">Registrar</button></form></Caixa>}
  </aside>
}

export default function Agenda({ctx}){
  const {s,dia,selecionar,id,recepcao}=ctx
  const [novo,setNovo]=useState(false),[filtro,filtrar]=useState('Todos'),[prof,setProf]=useState('')
  const diaTodo=s.agenda.filter(a=>a.dia===dia&&(!prof||a.prof===prof)).sort((a,b)=>a.hora.localeCompare(b.hora))
  const grupoFiltro=(a,f)=>f==='Todos'||(f==='Pendências'?!!impedimento(s,a)&&a.estado!=='Finalizado':f===situacao(s,a))
  const lista=diaTodo.filter(a=>grupoFiltro(a,filtro))
  const atual=lista.find(a=>a.id===id)||lista[0]
  function mudar(d,i){filtrar('Todos');setProf('');selecionar(d,i)}
  return <>
    <div className="linha topo"><div><h1>Agenda e pendências</h1><p>Documentos e sessões por horário de atendimento</p></div>
      <button className="principal" onClick={()=>setNovo(true)}><CalendarPlus/>Agendar</button></div>
    <div className="colunas"><section>
      <div className="linha ferramentas"><div className="acoes">
        <button aria-label="Dia anterior" onClick={()=>mudar(somar(dia,-1))}><ArrowLeft/></button>
        <input type="date" aria-label="Data da agenda" value={dia} onChange={e=>e.target.value&&mudar(e.target.value)}/>
        <button aria-label="Próximo dia" onClick={()=>mudar(somar(dia,1))}><ArrowRight/></button>
        <button onClick={()=>mudar(hoje())}>Hoje</button></div>
        <select aria-label="Profissional" value={prof} onChange={e=>setProf(e.target.value)}><option value="">Toda a equipe</option>{equipe.map(n=><option key={n}>{n}</option>)}</select>
      </div>
      <div className="abas">{['Todos','Pendências','Pronto','Finalizado'].map(f=><button key={f} aria-pressed={filtro===f} onClick={()=>filtrar(f)}>{f} <b>{diaTodo.filter(a=>grupoFiltro(a,f)).length}</b></button>)}</div>
      <div className="painel lista">{lista.map(a=>{
        const p=s.pacientes.find(p=>p.id===a.pid)
        const status=situacao(s,a)
        return <button key={a.id} aria-pressed={a===atual} onClick={()=>{selecionar(dia,a.id);if(innerWidth<840)requestAnimationFrame(()=>document.querySelector('.detalhe')?.scrollIntoView())}}>
          <strong>{a.hora}</strong><div><b>{p.nome}</b><small>{s.servicos[a.sid].nome} · {a.prof}</small></div>
          {tag(recepcao&&status==='Revisão'?'Pendente':status)}<ChevronRight/></button>})}
        {!lista.length&&<p className="vazio">Nenhum atendimento neste filtro.</p>}</div>
    </section>
    {atual&&<Detalhe key={atual.id} a={atual} ctx={ctx}/>}</div>
    {novo&&<Novo s={s} dia={dia} gravar={ctx.gravar} selecionar={mudar} sair={()=>setNovo(false)}/>}
  </>
}
