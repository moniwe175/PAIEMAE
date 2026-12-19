import fs from 'node:fs';
import { createClient } from '@supabase/supabase-js';

for (const l of fs.readFileSync('.env', 'utf8').split(/\r?\n/)) {
  const i = l.indexOf('=');
  if (i > 0 && !l.startsWith('#')) process.env[l.slice(0, i).trim()] = l.slice(i + 1).trim();
}
const sb = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_KEY);

const filePath = process.argv[2];
const buf = fs.readFileSync(filePath);
let text = buf.toString('utf8');
let enc = 'utf8';
if (text.includes('\uFFFD')) {
  text = buf.toString('latin1');
  enc = 'latin1';
}
text = text.replace(/^\uFEFF/, '');

const lines = text.split(/\r?\n/).filter((l) => l.trim().length > 0);
const sample = lines.slice(0, 25).join('\n');
const delim = (sample.match(/;/g) || []).length >= (sample.match(/,/g) || []).length ? ';' : ',';

function parseLine(line, d) {
  const res = [];
  let cur = '', q = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (c === '"') {
      if (q && line[i + 1] === '"') { cur += '"'; i++; }
      else q = !q;
    } else if (c === d && !q) { res.push(cur.trim()); cur = ''; }
    else cur += c;
  }
  res.push(cur.trim());
  return res;
}

function norm(s) {
  return String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
}

let headerIdx = lines.findIndex((l) => {
  const n = norm(l);
  return n.includes(delim) && n.includes('data') && (n.includes('servico') || n.includes('profissional') || n.includes('cliente'));
});
if (headerIdx === -1) headerIdx = 0;

const headers = parseLine(lines[headerIdx], delim);
console.log('Encoding:', enc, '| Delimitador:', JSON.stringify(delim), '| Header linha:', headerIdx + 1, '| Linhas de dados:', lines.length - 1 - headerIdx);
console.log('Cabecalhos (' + headers.length + '):', headers);

const normH = headers.map(norm);
const col = (cands) => {
  for (const c of cands) {
    const exact = normH.findIndex((h) => h === c);
    if (exact !== -1) return exact;
  }
  for (const c of cands) {
    const partial = normH.findIndex((h) => h.includes(c));
    if (partial !== -1) return partial;
  }
  return -1;
};

const iData = col(['data']);
const iHora = col(['hora']);
const iProf = col(['profissional']);
const iServ = col(['servico']);
const iDur = col(['duracao']);
const iCli = col(['cliente']);
const iVal = col(['valor']);
const iStatus = col(['status']);
const iObs = col(['observacoes', 'observacao']);

const profCounts = new Map();
const servStats = new Map();
const statusCounts = new Map();
const clientNames = new Set();
let minDate = null, maxDate = null;
let futureCount = 0;

for (let i = headerIdx + 1; i < lines.length; i++) {
  const r = parseLine(lines[i], delim);
  const dataStr = r[iData] || '';
  const m = dataStr.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  const isoDate = m ? `${m[3]}-${m[2]}-${m[1]}` : dataStr;
  if (isoDate && /^\d{4}-\d{2}-\d{2}$/.test(isoDate)) {
    if (!minDate || isoDate < minDate) minDate = isoDate;
    if (!maxDate || isoDate > maxDate) maxDate = isoDate;
    if (isoDate >= '2026-12-12') futureCount++;
  }

  const prof = r[iProf] || '(vazio)';
  profCounts.set(prof, (profCounts.get(prof) || 0) + 1);

  const serv = r[iServ] || '(vazio)';
  const dur = parseInt(String(r[iDur] || '').replace(/\D/g, ''), 10) || 0;
  const valRaw = String(r[iVal] || '').replace(/\./g, '').replace(',', '.');
  const val = parseFloat(valRaw) || 0;
  if (!servStats.has(serv)) servStats.set(serv, { count: 0, durations: new Map(), prices: [] });
  const st = servStats.get(serv);
  st.count++;
  st.durations.set(dur, (st.durations.get(dur) || 0) + 1);
  if (val > 0) st.prices.push(val);

  const status = r[iStatus] || '(vazio)';
  statusCounts.set(status, (statusCounts.get(status) || 0) + 1);

  if (r[iCli]) clientNames.add(norm(r[iCli]));
}

console.log('\nPeriodo:', minDate, 'ate', maxDate, '| De 12/12/2026 em diante:', futureCount);
console.log('\nProfissionais:', Object.fromEntries(profCounts));
console.log('\nStatus:', Object.fromEntries(statusCounts));
console.log('\nServicos encontrados (' + servStats.size + '):');
for (const [name, info] of [...servStats.entries()].sort((a, b) => b[1].count - a[1].count)) {
  const durs = [...info.durations.entries()].sort((a, b) => b[1] - a[1]).map(([d, c]) => `${d}min(${c}x)`).join(', ');
  const avgPrice = info.prices.length ? (info.prices.reduce((a, b) => a + b, 0) / info.prices.length).toFixed(2) : '0.00';
  console.log(`  - ${name}: ${info.count}x | duracoes: [${durs}] | preco medio: R$ ${avgPrice}`);
}

// Check client match against Supabase
let allClients = [];
for (let from = 0; ; from += 1000) {
  const { data } = await sb.from('clients').select('id, name').range(from, from + 999);
  if (!data || data.length === 0) break;
  allClients = allClients.concat(data);
  if (data.length < 1000) break;
}
const dbNames = new Set(allClients.map((c) => norm(c.name)));
let matched = 0, unmatched = [];
for (const cn of clientNames) {
  if (dbNames.has(cn)) matched++;
  else unmatched.push(cn);
}
console.log(`\nClientes unicos na agenda: ${clientNames.size} | Match exato por nome no banco: ${matched} | Sem match exato: ${unmatched.length}`);
if (unmatched.length > 0) {
  console.log('Exemplos sem match exato (ate 15):', unmatched.slice(0, 15));
}
