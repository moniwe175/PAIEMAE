import fs from 'node:fs';

const filePath = process.argv[2];
if (!filePath) {
  console.error('Uso: node scripts/analyze-trinks-csv.mjs <caminho.csv>');
  process.exit(1);
}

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
const semi = (sample.match(/;/g) || []).length;
const comma = (sample.match(/,/g) || []).length;
const delim = semi >= comma ? ';' : ',';

let headerIdx = lines.findIndex((l) => {
  const n = l.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  return n.includes(delim) && n.includes('nome') && (n.includes('celular') || n.includes('telefone') || n.includes('email') || n.includes('e-mail') || n.includes('cpf'));
});
if (headerIdx === -1) headerIdx = 0;
console.log('Cabecalho encontrado na linha:', headerIdx + 1);
if (headerIdx > 0) {
  console.log('Linhas de filtro/cabecalho do Trinks ignoradas:', lines.slice(0, headerIdx));
}

function parseLine(line, d) {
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

function norm(s) {
  return String(s || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

function digits(s) {
  const d = String(s || '').replace(/\D/g, '');
  if (d.startsWith('55') && d.length >= 12) return d.slice(2);
  return d;
}

const headers = parseLine(lines[headerIdx], delim);
console.log('Encoding:', enc, '| Delimitador:', JSON.stringify(delim), '| Linhas de dados:', lines.length - 1 - headerIdx);
console.log('Cabecalhos (' + headers.length + '):');
headers.forEach((h, i) => console.log(`  [${i}] ${h}`));

console.log('\nExemplos (3 primeiras linhas nao vazias):');
for (let i = headerIdx + 1; i <= Math.min(headerIdx + 3, lines.length - 1); i++) {
  const row = parseLine(lines[i], delim);
  const obj = {};
  headers.forEach((h, idx) => {
    if (row[idx]) obj[h] = row[idx];
  });
  console.log(`Linha ${i + 1}:`, obj);
}

// Identify key columns
const normHeaders = headers.map(norm);
const findCol = (cands) => {
  for (const c of cands) {
    const idx = normHeaders.findIndex((h) => h === c || h.includes(c));
    if (idx !== -1) return idx;
  }
  return -1;
};

const iNome = findCol(['nome completo', 'nome', 'cliente']);
const iCel = findCol(['celular', 'whatsapp']);
const iTel = findCol(['telefone', 'fone']);
const iEmail = findCol(['e-mail', 'email']);
const iCpf = findCol(['cpf']);
const iNasc = findCol(['data de nascimento', 'nascimento', 'aniversario']);

const byPhone = new Map();
const byCpf = new Map();
const byEmail = new Map();
const byName = new Map();
const byNameBirth = new Map();

let noName = 0;
let noPhone = 0;

for (let i = headerIdx + 1; i < lines.length; i++) {
  const cols = parseLine(lines[i], delim);
  const nome = iNome !== -1 ? norm(cols[iNome]) : '';
  const cel = iCel !== -1 ? digits(cols[iCel]) : '';
  const tel = iTel !== -1 ? digits(cols[iTel]) : '';
  const phone = cel || tel;
  const email = iEmail !== -1 ? norm(cols[iEmail]) : '';
  const cpf = iCpf !== -1 ? digits(cols[iCpf]) : '';
  const nasc = iNasc !== -1 ? String(cols[iNasc] || '').trim() : '';

  if (!nome) noName++;
  if (!phone) noPhone++;

  const rec = { line: i + 1, nome: cols[iNome] || '', phone, email, cpf, nasc };
  if (phone && phone.length >= 8) {
    if (!byPhone.has(phone)) byPhone.set(phone, []);
    byPhone.get(phone).push(rec);
  }
  if (cpf && cpf.length >= 11) {
    if (!byCpf.has(cpf)) byCpf.set(cpf, []);
    byCpf.get(cpf).push(rec);
  }
  if (email && email.includes('@')) {
    if (!byEmail.has(email)) byEmail.set(email, []);
    byEmail.get(email).push(rec);
  }
  if (nome) {
    if (!byName.has(nome)) byName.set(nome, []);
    byName.get(nome).push(rec);
    if (nasc) {
      const nb = `${nome}|${nasc}`;
      if (!byNameBirth.has(nb)) byNameBirth.set(nb, []);
      byNameBirth.get(nb).push(rec);
    }
  }
}

const countDups = (m) => [...m.values()].filter((arr) => arr.length > 1);
const dupPhone = countDups(byPhone);
const dupCpf = countDups(byCpf);
const dupEmail = countDups(byEmail);
const dupName = countDups(byName);
const dupNameBirth = countDups(byNameBirth);

console.log('\nAnalise de qualidade e duplicidades:');
console.log('  - Sem nome:', noName);
console.log('  - Sem telefone/celular:', noPhone);
console.log('  - Grupos com mesmo telefone:', dupPhone.length, '(registros extras:', dupPhone.reduce((s, a) => s + a.length - 1, 0) + ')');
console.log('  - Grupos com mesmo CPF:', dupCpf.length, '(registros extras:', dupCpf.reduce((s, a) => s + a.length - 1, 0) + ')');
console.log('  - Grupos com mesmo e-mail:', dupEmail.length, '(registros extras:', dupEmail.reduce((s, a) => s + a.length - 1, 0) + ')');
console.log('  - Grupos com mesmo nome:', dupName.length, '(registros extras:', dupName.reduce((s, a) => s + a.length - 1, 0) + ')');
console.log('  - Grupos com mesmo nome + nascimento:', dupNameBirth.length);

if (dupPhone.length > 0) {
  console.log('\nAmostra de duplicados por telefone (ate 5):');
  dupPhone.slice(0, 5).forEach((g) => console.log('  Telefone', g[0].phone, '->', g.map((x) => `L${x.line}:${x.nome}`).join(' | ')));
}
if (dupCpf.length > 0) {
  console.log('\nAmostra de duplicados por CPF (ate 5):');
  dupCpf.slice(0, 5).forEach((g) => console.log('  CPF', g[0].cpf, '->', g.map((x) => `L${x.line}:${x.nome}`).join(' | ')));
}
if (dupName.length > 0) {
  console.log('\nAmostra de duplicados por nome (ate 5):');
  dupName.slice(0, 5).forEach((g) => console.log('  Nome', g[0].nome, '->', g.map((x) => `L${x.line}(tel:${x.phone},nasc:${x.nasc})`).join(' | ')));
}
