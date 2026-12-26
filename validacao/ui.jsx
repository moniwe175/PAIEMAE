import React,{useState} from 'react'
import {ExternalLink, X, Copy, Check} from 'lucide-react'
import {dataBR, nomes,uid,gerar, faltantes} from './fluxo.mjs'

export function Caixa({titulo,sair,children}){
  return <div className="cortina"><section className="painel janela" role="dialog" aria-label={titulo} aria-modal="true">
    <div className="linha"><h2>{titulo}</h2><button aria-label="Fechar" onClick={sair}><X/></button></div>{children}
  </section></div>
}
export function Paciente({p}){return <div className="acoes"><strong className="avatar">{p.nome[0]}</strong><div><b>{p.nome}</b><small>{p.telefone}</small></div></div>}
export function tag(status){return <span className={'etiqueta '+(['Pronto','Respondido','Em dia','Finalizado'].includes(status)?'verde':status==='Revisão'?'amarelo':status==='Em atendimento'?'azul':'rosa')}>{status}</span>}
export function LinkPaciente({l}){
  const [ok,set]=useState(false)
  const url=location.origin+'/#pre/'+l.id
  return <div className="nota">
    <b>Código de teste · {l.codigo}</b><small>Use o mesmo navegador neste computador.</small>
    <div className="acoes"><a href={url} target="_blank" rel="noreferrer">Abrir como paciente <ExternalLink/></a>
      <button aria-label="Copiar link" onClick={async()=>{try{await navigator.clipboard.writeText(url);set(true)}catch{window.prompt('Copiar link',url)}}}>{ok?<Check/>:<Copy/>}</button></div>
  </div>
}
export function Servicos({ctx}){
  const {s,gravar}=ctx
  const [id,set]=useState('mass')
  const item=s.servicos[id]
  const [lista,trocar]=useState(item.docs)
  function selecionar(n){set(n);trocar(s.servicos[n]?.docs||[])}
  function salvar(e){
    e.preventDefault()
    const f=Object.fromEntries(new FormData(e.target))
    const key=id||uid()
    gravar(d=>{
      if(!f.nome.trim())throw Error('Dê um nome ao serviço.')
      if(f.laser&&!lista.includes('laser'))throw Error('Selecione a anamnese de laser para exigir os parâmetros de sessão.')
      if(Object.entries(d.servicos).some(([k,v])=>k!==key&&v.nome.toLowerCase()===f.nome.trim().toLowerCase()))throw Error('Esse serviço já existe.')
      d.servicos[key]={nome:f.nome.trim(),dias:Number(f.dias),docs:lista,pergunta:f.pergunta.trim(),presenca:!!f.presenca,laser:!!f.laser}
    },()=>set(key),'Regras atualizadas na agenda.')
  }
  return <><h1>Regras por serviço</h1><p>Os prazos são exemplos para validação. As mudanças afetam atendimentos em aberto.</p>
    <div className="colunas config"><div className="painel lista">{Object.entries(s.servicos).map(([k,v])=>
      <button key={k} aria-pressed={k===id} onClick={()=>selecionar(k)}><div><b>{v.nome}</b><small>{v.docs.length} exigências · {v.dias?v.dias+' dias':'por visita'}</small></div></button>)}
      <button onClick={()=>selecionar('')}>+ Criar serviço</button></div>
      <form key={id} className="painel vform" onSubmit={salvar}>
        <label>Serviço<input name="nome" defaultValue={item?.nome} required/></label>
        <h3>Obrigatórios para iniciar</h3>
        <div className="duo">{Object.entries(nomes).map(([k,v])=><label key={k} className="check"><input type="checkbox" checked={lista.includes(k)}
          onChange={e=>trocar(e.target.checked?[...lista,k]:lista.filter(t=>t!==k))}/>{v}</label>)}</div>
        <label>Validade da anamnese em dias<input type="number" min="0" max="3650" required name="dias" defaultValue={item?.dias??180}/></label>
        <small>Zero exige nova ficha por visita. Uma anamnese do mesmo modelo pode ser usada dentro desse prazo. Termos e plano são por visita. O contrato vale pelo pacote.</small>
        <label>Pergunta específica do pré-atendimento<input name="pergunta" defaultValue={item?.pergunta}/></label>
        <label className="check"><input type="checkbox" name="presenca" defaultChecked={item?.presenca??true}/>Exigir assinatura de comparecimento por sessão</label>
        <label className="check"><input type="checkbox" name="laser" defaultChecked={item?.laser}/>Exigir parâmetros de laser na finalização</label>
        <button className="principal">Salvar regras</button>
        <label className="check"><input type="checkbox" checked={s.excecao} onChange={()=>gravar(d=>{d.excecao=!d.excecao})}/>Permitir que Evelyn justifique exceções em atendimentos avulsos</label>
        <small>Configuração geral. Pacotes sempre exigem documentação em dia.</small>
      </form></div></>
}
export function Mensagens({ctx}){
  const {s,gravar,autor}=ctx
  return <><h1>WhatsApp simulado</h1><p>Os envios e códigos ficam neste navegador. Nenhuma mensagem sai da clínica.</p>
    <div className="colunas"><section>
      {s.links.filter(l=>!l.cancelado).map(l=>{
        const p=s.pacientes.find(p=>p.id===l.pid)
        const a=s.agenda.find(b=>l.ids.includes(b.id))
        const estado=l.respondido?'Respondido':!p.avisos?'Pausado':!faltantes(s,a).length?'Resolvido':l.fim<Date.now()?'Expirado':'Pendente'
        return <article key={l.id} className="painel mensagem">
          <div className="linha"><Paciente p={p}/>{tag(estado)}</div>
          <p>Olá, {p.nome.split(' ')[0]}! Para a visita de {dataBR(l.dia)}, confira as perguntas no link abaixo.</p>
          <small>{l.ids.map(id=>s.servicos[s.agenda.find(a=>a.id===id).sid].nome).join(' · ')}</small>
          <small>Simulação de envio em {new Date(l.quando).toLocaleString('pt-BR')}</small>
          {l.lembrete&&<small>Lembrete simulado em {new Date(l.lembrete).toLocaleString('pt-BR')}</small>}
          {estado==='Pendente'&&<><LinkPaciente l={l}/><button disabled={!!l.lembrete} onClick={()=>gravar(d=>{d.links.find(m=>m.id===l.id).lembrete=new Date().toISOString()})}>Simular lembrete</button></>}
          {estado==='Expirado'&&<button onClick={()=>gravar(d=>gerar(d,a,true))}>Gerar novo link</button>}
        </article>})}
      {!s.links.length&&<p>Nenhum envio para simular.</p>}</section>
      <aside className="painel vform">
        <h2>Automação local</h2>
        <p>Um link por paciente e dia, válido por 24 horas. O simulador roda com a página aberta e ignora documentos em dia.</p>
        {autor==='Evelyn'&&<form className="vform" onSubmit={e=>{e.preventDefault();const f=Object.fromEntries(new FormData(e.target));gravar(d=>{d.auto=!!f.auto;d.antecedencia=+f.horas;d.lembrar=+f.lembrar},null,'Automação salva.')}}>
          <label className="check"><input type="checkbox" defaultChecked={s.auto} name="auto"/>Simular envio automático</label>
          <label>Antecedência em horas<input required name="horas" type="number" min="0" max="24" defaultValue={s.antecedencia}/></label>
          <label>Lembrete após quantas horas?<input required name="lembrar" type="number" min="1" max="23" defaultValue={s.lembrar}/></label>
          <button>Salvar automação</button></form>}
        <h3>Pacientes que aceitam avisos</h3>
        {s.pacientes.map(p=><label key={p.id} className="check"><input type="checkbox" checked={p.avisos} onChange={()=>gravar(d=>{
          d.pacientes.find(x=>x.id===p.id).avisos=!p.avisos
          if(p.avisos)d.links.filter(l=>l.pid===p.id&&!l.respondido).forEach(l=>{l.cancelado=true})
        })}/>{p.nome}</label>)}
      </aside></div></>
}
