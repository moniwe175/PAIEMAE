import React,{useState} from 'react'
import {Termos} from './Termos'
import {requisitos} from './fluxo.mjs'
import Assinatura from '../src/components/anamnese/AssinaturaLocal'
import { grupo, registrar, eventos, dataBR, hora, faltantes } from './fluxo.mjs'

const comuns=['Alergias','Medicamentos em uso','Gestação ou amamentação','Cirurgias recentes']
export default function Paciente({s,token,gravar}){
  const [liberado,set]=useState(false)
  const [erro,aviso]=useState('')
  const [ass,assinar]=useState({})
  const [assinados,definir]=useState({})
  const link=s.links.find(l=>l.id===token)
  const pessoa=s.pacientes.find(p=>p.id===link?.pid)
  const anteriores=eventos(s,link?.pid).find(e=>e.tipo==='pre')
  const a=s.agenda.find(t=>link?.ids.includes(t.id))
  const visitas=a?faltantes(s,a).filter(b=>link.ids.includes(b.id)):[]
  const invalido=!link||link.cancelado||!pessoa?.avisos||Date.now()>=link.fim
  function enviar(e){
    e.preventDefault()
    const respostas=Object.fromEntries(new FormData(e.target))
    if(!ass.cliente)return aviso('Assine para concluir.')
    const mudou=respostas.alteracao==='Sim'||!!anteriores&&comuns.some(k=>respostas[k]!==anteriores.respostas[k])
    gravar(d=>{
      const l=d.links.find(x=>x.id===token)
      if(l.respondido||l.cancelado||Date.now()>=l.fim)throw Error('Link encerrado.')
      l.respondido=hora()
      for(const {item,tipo,aid} of Object.values(assinados)){
        const visita=visitas.find(v=>v.id===aid)
        if(!visita || !requisitos(d,visita).some(r=>r.tipo===tipo&&r.status==='Pendente'))throw Error('A documentação mudou. Atualize a página.')
        registrar(d,visita,'assinatura',pessoa.nome,{documento:tipo,rascunho:item})
      }
      registrar(d,a,'pre',pessoa.nome,{grupo:grupo(a),respostas,mudou,assinatura:ass.cliente,servicos:visitas.map(x=>x.sid)})
    })
  }
  return <div className="portal"><strong className="marca">Evelyn Esthetic Center</strong>
    <section className="painel">
    <small>SIMULAÇÃO LOCAL · Use somente dados fictícios</small>
    {invalido?<h2>Este link está indisponível. Solicite outro na recepção.</h2>:link.respondido?<><h2>Respostas recebidas</h2><p>A profissional vai revisar suas informações na visita. Pode fechar esta aba.</p></>:!visitas.length?<h2>Não há pendências.</h2>:!liberado?
      <form className="vform" onSubmit={e=>{e.preventDefault();if(e.target.elements.codigo.value===link.codigo){set(true);aviso('')}else aviso('Código incorreto. Confira a mensagem simulada.')}}>
        <h1>Pré-atendimento</h1><label>Código de teste da mensagem<input name="codigo" required inputMode="numeric" maxLength="6"/></label><button className="principal">Conferir código</button>
      </form>:<form className="vform" onSubmit={enviar}>
      <h2>Olá, {pessoa.nome}</h2><p>Visita em {dataBR(link.dia)} · Confirme seus dados uma única vez para os serviços abaixo.</p>
      <label>Telefone<input name="Telefone" defaultValue={anteriores?.respostas.Telefone||pessoa.telefone} required/></label>
      {comuns.map(k=><label key={k}>{k}<input name={k} defaultValue={anteriores?.respostas[k]} required placeholder="Descreva ou informe que não há"/></label>)}
      <label>Houve mudança na sua saúde desde a última visita?<select name="alteracao" required defaultValue=""><option value="">Selecione</option><option>Sim</option><option>Não</option></select></label>
      {visitas.map(v=><section key={v.id}><h3>{v.hora} · {s.servicos[v.sid].nome}</h3>
        <label>{s.servicos[v.sid].pergunta||'O que gostaria de informar?'}<textarea name={s.servicos[v.sid].nome+' · '+v.hora} required/></label></section>)}
      <Termos s={s} p={pessoa} visitas={visitas} assinados={assinados} definir={definir}/>
      <label className="check"><input type="checkbox" required/>Conferi as respostas. A assinatura abaixo se refere ao pré-atendimento.</label>
      <Assinatura campo="cliente" titulo="Assinatura do pré-atendimento" setAssinaturas={assinar}/>
      <button className="principal">Enviar respostas</button></form>}
    {erro&&<p role="alert">{erro}</p>}</section></div>
}
