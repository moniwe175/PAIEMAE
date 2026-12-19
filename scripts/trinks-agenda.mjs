import fs from 'node:fs';
import path from 'node:path';
import { createClient } from '@supabase/supabase-js';

for (const l of fs.readFileSync(path.resolve(process.cwd(), '.env'), 'utf8').split(/\r?\n/)) {
  const i = l.indexOf('=');
  if (i > 0 && !l.startsWith('#')) process.env[l.slice(0, i).trim()] = l.slice(i + 1).trim();
}
const sb = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
});

function norm(s) {
  return String(s || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

function phoneKey(raw) {
  const d = String(raw || '').replace(/\D/g, '');
  const local = d.startsWith('55') && d.length >= 12 ? d.slice(2) : d;
  if (local.length === 11) return `${local.slice(0, 2)}_${local.slice(3)}`;
  if (local.length === 10) return `${local.slice(0, 2)}_${local.slice(2)}`;
  return local;
}

function formatPhone(raw) {
  const d = String(raw || '').replace(/\D/g, '');
  const local = d.startsWith('55') && d.length >= 12 ? d.slice(2) : d;
  if (local.length === 11) return `(${local.slice(0, 2)}) ${local.slice(2, 7)}-${local.slice(7)}`;
  if (local.length === 10) return `(${local.slice(0, 2)}) ${local.slice(2, 6)}-${local.slice(6)}`;
  return String(raw || '').trim();
}

function parseLine(line, d = ';') {
  const res = [];
  let cur = '';
  let q = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (c === '"') {
      if (q && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else {
        q = !q;
      }
    } else if (c === d && !q) {
      res.push(cur.trim());
      cur = '';
    } else {
      cur += c;
    }
  }
  res.push(cur.trim());
  return res;
}

function isNailService(serviceName, categoryName) {
  const s = norm(serviceName);
  const c = norm(categoryName);
  return (
    s.includes('manicure') ||
    s.includes('pedicure') ||
    s.includes('unha') ||
    s.includes('esmaltacao') ||
    s.includes('plastica dos pes') ||
    s.includes('spa dos pes') ||
    s.includes('remocao') ||
    c.includes('maos e pes') ||
    c.includes('manicure')
  );
}

function mapCategory(trinksCat, serviceName) {
  const s = norm(serviceName);
  const c = norm(trinksCat);
  if (s.includes('massagem') || s.includes('shiatsu') || s.includes('reflexologia') || s.includes('bambuterapia')) return 'Massagem';
  if (s.includes('drenagem') || s.includes('modeladora') || s.includes('criofrequencia') || s.includes('endermoterapia') || s.includes('bandagem') || s.includes('esfoliacao')) return 'Massagem';
  if (s.includes('limpeza') || c.includes('facial')) return 'Limpeza';
  if (s.includes('depilacao') || c.includes('depilacao')) return 'Depilação';
  return 'Combo';
}

function mapProfessional(raw) {
  const p = norm(raw);
  if (p === 'barbara') return 'Mass. Bárbara';
  if (p === 'bira') return 'Bira';
  if (p === 'evelyn') return 'Evelyn';
  return null; // Exclui Fabiana, Erica e linhas vazias
}

function mapStatus(raw) {
  const s = norm(raw);
  if (s === 'finalizado') return 'finalizado';
  if (s === 'cancelado') return 'cancelado';
  if (s.includes('nao compareceu') || s.includes('faltou')) return 'falta';
  if (s === 'confirmado') return 'confirmado';
  if (s === 'em atendimento') return 'em_atendimento';
  return 'aguardando_confirmacao';
}

function genServiceId(idx) {
  return 'svc_trinks_' + idx + '_' + Date.now().toString(36).slice(-4);
}

async function main() {
  const filePath = process.argv[2];
  const dryRun = process.argv.includes('--dry-run');
  if (!filePath) {
    throw new Error('Uso: node scripts/trinks-agenda.mjs <arquivo.csv> [--dry-run]');
  }

  const buf = fs.readFileSync(filePath);
  let text = buf.toString('utf8');
  if (text.includes('\uFFFD')) text = buf.toString('latin1');
  text = text.replace(/^\uFEFF/, '');

  const lines = text.split(/\r?\n/).filter((l) => l.trim().length > 0);
  let headerIdx = lines.findIndex((l) => {
    const n = norm(l);
    return n.includes(';') && n.includes('data') && n.includes('profissional') && n.includes('cliente');
  });
  if (headerIdx === -1) headerIdx = 0;

  const headers = parseLine(lines[headerIdx], ';').map(norm);
  const col = (cands) => {
    for (const c of cands) {
      const exact = headers.findIndex((h) => h === c);
      if (exact !== -1) return exact;
    }
    for (const c of cands) {
      const partial = headers.findIndex((h) => h.includes(c));
      if (partial !== -1) return partial;
    }
    return -1;
  };

  const iData = col(['data']);
  const iHora = col(['hora']);
  const iProf = col(['profissional']);
  const iCat = col(['categoria servico']);
  const iServ = col(['servico']);
  const iDur = col(['duracao']);
  const iCli = col(['cliente']);
  const iTel = col(['telefones', 'telefone']);
  const iVal = col(['valor']);
  const iStatus = col(['status']);
  const iObs = col(['observacoes', 'observacao']);

  // Load existing services
  const { data: existingServices, error: svcErr } = await sb.from('servicos').select('*');
  if (svcErr) throw new Error(`Erro ao carregar servicos: ${svcErr.message}`);
  const serviceByNorm = new Map();
  for (const s of existingServices || []) {
    serviceByNorm.set(norm(s.nome), s);
  }

  // Load existing clients for matching
  let allClients = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await sb.from('clients').select('id, name, phone').range(from, from + 999);
    if (error) throw new Error(`Erro ao carregar clientes: ${error.message}`);
    if (!data || data.length === 0) break;
    allClients = allClients.concat(data);
    if (data.length < 1000) break;
  }
  const clientByName = new Map();
  const clientByPhone = new Map();
  for (const c of allClients) {
    clientByName.set(norm(c.name), c);
    const pk = phoneKey(c.phone);
    if (pk && !clientByPhone.has(pk)) clientByPhone.set(pk, c);
  }

  // First pass: collect filtered rows and service stats
  const filteredRows = [];
  const newServiceStats = new Map();
  let excludedProf = 0;
  let excludedNail = 0;
  let withObs = 0;

  for (let i = headerIdx + 1; i < lines.length; i++) {
    const r = parseLine(lines[i], ';');
    const profName = mapProfessional(r[iProf]);
    if (!profName) {
      excludedProf++;
      continue;
    }
    const servName = (r[iServ] || '').trim();
    const catName = (r[iCat] || '').trim();
    if (!servName || isNailService(servName, catName)) {
      excludedNail++;
      continue;
    }

    const dur = parseInt(String(r[iDur] || '').replace(/\D/g, ''), 10) || 50;
    const val = parseFloat(String(r[iVal] || '').replace(/\./g, '').replace(',', '.')) || 0;
    const obs = (r[iObs] || '').trim();
    if (obs) withObs++;

    // Aggregate service catalog stats
    const sNorm = norm(servName);
    if (!newServiceStats.has(sNorm)) {
      newServiceStats.set(sNorm, { nome: servName, cat: catName, durations: new Map(), prices: [], count: 0 });
    }
    const st = newServiceStats.get(sNorm);
    st.count++;
    st.durations.set(dur, (st.durations.get(dur) || 0) + 1);
    if (val > 0) st.prices.push(val);

    filteredRows.push({
      dataStr: (r[iData] || '').trim(),
      horaStr: (r[iHora] || '').trim(),
      profName,
      servName,
      dur,
      val,
      cliName: (r[iCli] || '').trim(),
      cliPhone: (r[iTel] || '').trim(),
      status: mapStatus(r[iStatus]),
      obs,
    });
  }

  // Determine services to create
  const servicesToInsert = [];
  let idxCounter = 1;
  for (const [sNorm, info] of newServiceStats.entries()) {
    // Check exact match or Limpeza de Pele -> Limpeza de Pele Profunda
    if (serviceByNorm.has(sNorm)) continue;
    if (sNorm === 'limpeza de pele' && serviceByNorm.has('limpeza de pele profunda')) {
      serviceByNorm.set(sNorm, serviceByNorm.get('limpeza de pele profunda'));
      continue;
    }

    // Default duration: 50 min for massages/drainage, otherwise most frequent duration in agenda
    const isMassage = sNorm.includes('massagem') || sNorm.includes('drenagem') || sNorm.includes('shiatsu') || sNorm.includes('bambuterapia');
    const mostFreqDur = [...info.durations.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] || 50;
    const defaultDur = isMassage ? 50 : mostFreqDur;
    const avgPrice = info.prices.length ? Math.round((info.prices.reduce((a, b) => a + b, 0) / info.prices.length) * 100) / 100 : 0;

    const svcObj = {
      id: genServiceId(idxCounter++),
      nome: info.nome,
      categoria: mapCategory(info.cat, info.nome),
      duracao: defaultDur,
      preco: avgPrice,
      comissao: 0,
      ativo: true,
      descricao: JSON.stringify({ text: '', fichas: [] }),
      dias_para_retorno: null,
      exige_preparo: false,
      exige_pos_procedimento: false,
      sessoes_pacote: null,
    };
    servicesToInsert.push(svcObj);
    serviceByNorm.set(sNorm, svcObj);
  }

  // Build appointment payloads
  let matchedByName = 0;
  let matchedByPhone = 0;
  let unmatchedClient = 0;
  const appointmentsToInsert = [];

  for (const row of filteredRows) {
    const dm = row.dataStr.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
    if (!dm) continue;
    const isoDate = `${dm[3]}-${dm[2]}-${dm[1]}`;
    const hora = row.horaStr.length === 5 ? `${row.horaStr}:00` : row.horaStr || '09:00:00';

    const cNorm = norm(row.cliName);
    const pk = phoneKey(row.cliPhone);
    let client = clientByName.get(cNorm);
    if (client) {
      matchedByName++;
    } else if (pk && clientByPhone.has(pk)) {
      client = clientByPhone.get(pk);
      matchedByPhone++;
    } else {
      unmatchedClient++;
    }

    const svc = serviceByNorm.get(norm(row.servName));

    appointmentsToInsert.push({
      client_name: client?.name || row.cliName,
      client_phone: client?.phone || formatPhone(row.cliPhone) || '',
      client_id: client?.id || null,
      procedure: svc?.nome || row.servName,
      professional: row.profName,
      appointment_date: isoDate,
      appointment_time: hora,
      status: row.status,
      exames_pendentes: false,
      notes: JSON.stringify({
        valor: row.val,
        duracao: row.dur,
        service_id: svc?.id || null,
        observacoes: row.obs,
        fixo: false,
        ficha_pendente: false,
      }),
    });
  }

  console.log('=== RESUMO DA ANALISE (AGENDA + SERVICOS) ===');
  console.log(`Excluidos (Fabiana / Erica / vazios): ${excludedProf}`);
  console.log(`Excluidos (Unhas / Manicure / Pedicure): ${excludedNail}`);
  console.log(`Agendamentos validos para importar: ${appointmentsToInsert.length}`);
  console.log(`  - Com observacoes preenchidas: ${withObs}`);
  console.log(`  - Match cliente por nome: ${matchedByName} | por telefone: ${matchedByPhone} | sem cadastro em clients: ${unmatchedClient}`);
  console.log(`Novos servicos a cadastrar (${servicesToInsert.length}):`);
  for (const s of servicesToInsert) {
    console.log(`  - ${s.nome} [${s.categoria}] | ${s.duracao} min | R$ ${s.preco.toFixed(2)}`);
  }

  if (dryRun) {
    console.log('\nModo --dry-run ativo. Nenhum dado foi gravado.');
    return;
  }

  if (servicesToInsert.length > 0) {
    const { error: insSvcErr } = await sb.from('servicos').insert(servicesToInsert);
    if (insSvcErr) throw new Error(`Erro ao inserir servicos: ${insSvcErr.message}`);
    console.log(`\nServicos cadastrados: ${servicesToInsert.length}`);
  }

  const batchSize = 200;
  let inserted = 0;
  for (let i = 0; i < appointmentsToInsert.length; i += batchSize) {
    const chunk = appointmentsToInsert.slice(i, i + batchSize);
    const { error: insAptErr } = await sb.from('appointments').insert(chunk);
    if (insAptErr) throw new Error(`Erro ao inserir agendamentos lote ${i}: ${insAptErr.message}`);
    inserted += chunk.length;
    console.log(`  Agendamentos importados: ${inserted}/${appointmentsToInsert.length}...`);
  }

  console.log(`\nImportacao concluida! ${servicesToInsert.length} servicos e ${inserted} agendamentos gravados.`);
}

main().catch((err) => {
  console.error('Erro:', err.message || err);
  process.exit(1);
});
