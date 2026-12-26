import test from 'node:test'
import assert from 'node:assert/strict'
import {iniciar,automatizar,registrar,impedimento,situacao,requisitos,hoje,somar,encerrar,saldo,selo,convite} from './fluxo.mjs'

test('uma visita recebe um único link, inclusive com dois serviços',()=>{
  const s=iniciar()
  automatizar(s)
  automatizar(s)
  assert.equal(convite(s,s.agenda[0]).ids.length,2)
  assert.equal(s.links.filter(l=>l.pid==='0').length,1)
  assert.equal(convite(s,s.agenda[2]),undefined)
  assert.equal(s.links.length,3)
})
test('opt-out e automação desligada impedem geração',()=>{
  const s=iniciar()
  s.auto=false
  automatizar(s)
  assert.equal(s.links.length,0)
  s.auto=true
  s.pacientes[0].avisos=false
  automatizar(s)
  assert.equal(convite(s,s.agenda[0]),undefined)
})
test('o prazo usa o serviço e expira no dia previsto',()=>{
  const s=iniciar(),a=s.agenda[2]
  assert.equal(situacao(s,a),'Pronto')
  s.servicos.mass.dias=35
  assert.equal(requisitos(s,a)[0].status,'Vencida')
  s.servicos.mass.dias=36
  assert.equal(situacao(s,a),'Pronto')
  a.dia=somar(hoje(),1)
  assert.equal(situacao(s,a),'Revisão')
})
test('uma mudança exige revisão e não desconta uma sessão bloqueada',()=>{
  const s=iniciar(),a=s.agenda[2]
  a.estado='Em atendimento'
  registrar(s,a,'mudanca','Evelyn')
  assert.equal(requisitos(s,a)[0].status,'Revisar saúde')
  assert.throws(()=>encerrar(s,a,'Evelyn',{nota:'exemplo',assinatura:'teste'}))
  assert.equal(saldo(s,s.pacotes[1]),4)
  registrar(s,a,'massoterapia','Evelyn')
  assert.equal(impedimento(s,a),'')
  assert.throws(()=>encerrar(s,a,'Evelyn',{nota:'exemplo'}))
  encerrar(s,a,'Evelyn',{nota:'exemplo',assinatura:'teste'})
  assert.throws(()=>encerrar(s,a,'Evelyn',{nota:'exemplo',assinatura:'teste'}))
  assert.equal(saldo(s,s.pacotes[1]),3)
})
test('a assinatura do paciente não substitui a conferência profissional',()=>{
  const s=iniciar(),a=s.agenda[1]
  registrar(s,a,'massoterapia','Evelyn')
  registrar(s,a,'assinatura','Clara',{documento:'contrato'})
  assert.ok(impedimento(s,a))
  assert.equal(situacao(s,a),'Assinatura')
  registrar(s,a,'contrato','Bárbara')
  assert.equal(impedimento(s,a),'')
  const outra={...a,id:'outro',pack:'pacote-novo'}
  assert.equal(requisitos(s,outra)[1].status,'Pendente')
})
test('laser exige parâmetros da própria sessão',()=>{
  const s=iniciar(),a=s.agenda[0]
  registrar(s,a,'laser','Evelyn')
  a.estado='Em atendimento'
  const dados={nota:'exemplo',assinatura:'teste'}
  assert.throws(()=>encerrar(s,a,'Evelyn',dados))
  registrar(s,a,'parametros','Evelyn')
  encerrar(s,a,'Evelyn',dados)
  assert.equal(a.estado,'Finalizado')
})
test('alteração do conteúdo muda o resumo do registro',async()=>{
  const r={nota:'original'}
  r.hash=await selo(r)
  assert.equal(r.hash,await selo(r))
  assert.notEqual(r.hash,await selo({...r,nota:'alterada'}))
})
