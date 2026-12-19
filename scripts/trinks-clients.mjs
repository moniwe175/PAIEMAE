import fs from 'node:fs';
import path from 'node:path';
import { createClient } from '@supabase/supabase-js';

const DEFAULT_SUPABASE_URL = 'https://ecwizjyflxcickbfzhcp.supabase.co';
const DEFAULT_SUPABASE_ANON_KEY =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImVjd2l6anlmbHhjaWNrYmZ6aGNwIiwicm9sZSI6ImFub24iLCJpYXQiOjE3Nzc0MDAwODUsImV4cCI6MjA5Mjk3NjA4NX0.o6v0_Z0XhIjFhlD8P4MBZN2F9t_ljXq0sJ8ZsvDWQBA';

function loadDotEnv(envPath) {
  if (!fs.existsSync(envPath)) return;
  const raw = fs.readFileSync(envPath, 'utf8');
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eqIdx = trimmed.indexOf('=');
    if (eqIdx === -1) continue;
    const key = trimmed.slice(0, eqIdx).trim();
    let val = trimmed.slice(eqIdx + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    if (!process.env[key] && val) {
      process.env[key] = val;
    }
  }
}

function parseArgs(argv) {
  const args = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    const token = argv[i];
    if (token.startsWith('--')) {
      const key = token.slice(2);
      const next = argv[i + 1];
      if (!next || next.startsWith('--')) {
        args[key] = true;
      } else {
        args[key] = next;
        i++;
      }
    } else {
      args._.push(token);
    }
  }
  return args;
}

async function createAuthenticatedClient(args) {
  const url = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || DEFAULT_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (serviceKey) {
    return {
      supabase: createClient(url, serviceKey, {
        auth: { persistSession: false, autoRefreshToken: false },
      }),
      mode: 'service_role',
    };
  }

  const anonKey = process.env.SUPABASE_KEY || process.env.VITE_SUPABASE_ANON_KEY || DEFAULT_SUPABASE_ANON_KEY;
  const email = args.email || process.env.SUPABASE_ADMIN_EMAIL;
  const password = args.password || process.env.SUPABASE_ADMIN_PASSWORD;

  if (!email || !password) {
    throw new Error(
      'Credenciais nao encontradas. Defina SUPABASE_SERVICE_KEY no arquivo PAIEMAE/.env ' +
      'ou passe --email "seu@email.com" --password "sua_senha".'
    );
  }

  const supabase = createClient(url, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  if (error || !data?.session) {
    throw new Error(`Falha ao autenticar no Supabase: ${error?.message || 'sessao invalida'}`);
  }

  return { supabase, mode: `user:${data.user.email}`, userId: data.user.id };
}

function cleanTitleCase(name) {
  if (!name) return '';
  const lowers = new Set(['de', 'da', 'do', 'dos', 'das', 'e']);
  return name
    .replace(/^["']|["']$/g, '')
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)
    .map((word, idx) => (idx > 0 && lowers.has(word) ? word : word.charAt(0).toUpperCase() + word.slice(1)))
    .join(' ');
}

function preferBetterName(currentName, candidateName) {
  if (!candidateName) return currentName;
  if (!currentName) return candidateName;
  const curWords = currentName.trim().split(/\s+/).length;
  const candWords = candidateName.trim().split(/\s+/).length;
  if (candWords !== curWords) {
    return candWords > curWords ? candidateName : currentName;
  }
  return candidateName.length > currentName.length ? candidateName : currentName;
}

function preferBetterEmail(currentEmail, candidateEmail) {
  if (!candidateEmail) return currentEmail || '';
  if (!currentEmail) return candidateEmail;
  const curIsGmail = currentEmail.toLowerCase().includes('@gmail.');
  const candIsGmail = candidateEmail.toLowerCase().includes('@gmail.');
  if (candIsGmail && !curIsGmail) return candidateEmail;
  return currentEmail;
}

function phoneDigits(raw) {
  if (!raw) return '';
  const d = String(raw).replace(/\D/g, '');
  if (!d) return '';
  return d.startsWith('55') && d.length >= 12 ? d.slice(2) : d;
}

function canonicalPhoneKey(raw) {
  const d = phoneDigits(raw);
  if (d.length < 8) return '';
  if (d.length === 11) return `${d.slice(0, 2)}_${d.slice(3)}`; // DDD + 8 ultimos
  if (d.length === 10) return `${d.slice(0, 2)}_${d.slice(2)}`; // DDD + 8 ultimos
  return d;
}

function normalizePhone(raw) {
  const local = phoneDigits(raw);
  if (!local) return '';
  if (local.length === 11) {
    return `(${local.slice(0, 2)}) ${local.slice(2, 7)}-${local.slice(7)}`;
  }
  if (local.length === 10) {
    return `(${local.slice(0, 2)}) ${local.slice(2, 6)}-${local.slice(6)}`;
  }
  return String(raw).trim();
}

function normalizeBirthdate(raw) {
  if (!raw) return null;
  const v = String(raw).trim();
  if (!v) return null;
  const br = v.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (br) return `${br[3]}-${br[2]}-${br[1]}`;
  const iso = v.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}`;
  return null;
}

function detectDelimiter(lines) {
  const sample = lines.slice(0, 25).join('\n');
  const semicolons = (sample.match(/;/g) || []).length;
  const commas = (sample.match(/,/g) || []).length;
  const tabs = (sample.match(/\t/g) || []).length;
  if (tabs > semicolons && tabs > commas) return '\t';
  return semicolons >= commas ? ';' : ',';
}

function parseCsvLine(line, delimiter) {
  const result = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === delimiter && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

function readCsvText(filePath) {
  const buf = fs.readFileSync(filePath);
  const utf8 = buf.toString('utf8');
  if (utf8.includes('\uFFFD')) {
    return buf.toString('latin1');
  }
  return utf8.replace(/^\uFEFF/, '');
}

function normalizeHeader(h) {
  return String(h || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

function findColumn(headers, candidates) {
  for (const cand of candidates) {
    const idx = headers.findIndex((h) => h === cand || h.includes(cand));
    if (idx !== -1) return idx;
  }
  return -1;
}

async function cmdStatus(supabase) {
  const tables = ['clients', 'appointments', 'anamneses', 'patient_packages', 'patient_documents', 'appointment_waitlist'];
  console.log('Contagem atual no Supabase:');
  for (const t of tables) {
    const { count, error } = await supabase.from(t).select('*', { count: 'exact', head: true });
    if (error) {
      console.log(`  - ${t}: erro (${error.message})`);
    } else {
      console.log(`  - ${t}: ${count ?? 0}`);
    }
  }
}

async function cmdClear(supabase, args) {
  const { count: beforeCount, error: countErr } = await supabase
    .from('clients')
    .select('*', { count: 'exact', head: true });
  if (countErr) throw new Error(`Erro ao contar clientes: ${countErr.message}`);

  console.log(`Clientes encontrados antes da limpeza: ${beforeCount ?? 0}`);
  if (!args.confirm) {
    console.log('Modo simulacao. Para apagar de verdade, rode novamente com --confirm.');
    return;
  }

  if ((beforeCount ?? 0) === 0) {
    console.log('Tabela clients ja esta vazia.');
    return;
  }

  let totalDeleted = 0;
  while (true) {
    const { data: batch, error: fetchErr } = await supabase.from('clients').select('id').limit(500);
    if (fetchErr) throw new Error(`Erro ao buscar lote para exclusao: ${fetchErr.message}`);
    if (!batch || batch.length === 0) break;

    const ids = batch.map((r) => r.id);
    const { error: delErr } = await supabase.from('clients').delete().in('id', ids);
    if (delErr) throw new Error(`Erro ao deletar lote: ${delErr.message}`);

    totalDeleted += ids.length;
    console.log(`  Removidos ${totalDeleted}...`);
  }

  console.log(`Limpeza concluida! Total removido: ${totalDeleted} clientes.`);
}

async function cmdImport(supabase, filePath, args, userId) {
  if (!filePath) {
    throw new Error('Informe o caminho do arquivo CSV. Ex: node scripts/trinks-clients.mjs import ./clientes_trinks.csv');
  }
  const resolved = path.resolve(filePath);
  if (!fs.existsSync(resolved)) {
    throw new Error(`Arquivo nao encontrado: ${resolved}`);
  }

  const text = readCsvText(resolved);
  const rawLines = text.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (rawLines.length < 2) {
    throw new Error('Planilha vazia ou sem linhas de dados.');
  }

  const delimiter = detectDelimiter(rawLines);
  let headerIdx = rawLines.findIndex((line) => {
    const norm = normalizeHeader(line);
    return norm.includes(delimiter) && norm.includes('nome') && (norm.includes('celular') || norm.includes('telefone') || norm.includes('email') || norm.includes('e-mail') || norm.includes('cpf'));
  });
  if (headerIdx === -1) headerIdx = 0;

  const headers = parseLineOrCsv(rawLines[headerIdx], delimiter).map(normalizeHeader);
  const idxNome = findColumn(headers, ['nome completo', 'nome', 'cliente']);
  const idxTel1 = findColumn(headers, ['telefone 1', 'celular', 'whatsapp', 'telefone celular']);
  const idxTel2 = findColumn(headers, ['telefone 2', 'telefone', 'fone', 'tel']);
  const idxEmail = findColumn(headers, ['e-mail', 'email']);
  const idxCpf = findColumn(headers, ['cpf']);
  const idxNasc = findColumn(headers, ['data de nascimento', 'nascimento', 'aniversario', 'dt nascimento']);
  const idxInstagram = findColumn(headers, ['instagram', 'insta']);
  const idxComoConheceu = findColumn(headers, ['como nos conheceu', 'canal']);
  const idxOrigem = findColumn(headers, ['origem']);

  if (idxNome === -1) {
    throw new Error(`Coluna de nome nao encontrada nos cabecalhos: ${headers.join(', ')}`);
  }

  const records = [];
  const phoneMap = new Map();
  const cpfMap = new Map();
  const emailMap = new Map();
  const nameBirthMap = new Map();
  const mergedLogs = [];
  let skippedNoName = 0;

  for (let i = headerIdx + 1; i < rawLines.length; i++) {
    const cols = parseCsvLine(rawLines[i], delimiter);
    const rawNome = cols[idxNome] || '';
    const nome = cleanTitleCase(rawNome);
    if (!nome || normalizeHeader(nome) === 'nome') {
      skippedNoName++;
      continue;
    }

    const rawT1 = idxTel1 !== -1 ? cols[idxTel1] : '';
    const rawT2 = idxTel2 !== -1 ? cols[idxTel2] : '';
    const rawPhone = rawT1 || rawT2;
    const phone = normalizePhone(rawPhone) || '(00) 00000-0000';
    const pKey = canonicalPhoneKey(rawPhone);
    const cpf = idxCpf !== -1 ? phoneDigits(cols[idxCpf]) : '';
    const email = idxEmail !== -1 ? (cols[idxEmail] || '').trim().toLowerCase() : '';
    const birthdate = idxNasc !== -1 ? normalizeBirthdate(cols[idxNasc]) : null;
    const instagram = idxInstagram !== -1 ? (cols[idxInstagram] || '').trim() : '';
    const comoConheceu = idxComoConheceu !== -1 ? (cols[idxComoConheceu] || '').trim() : '';
    const origemRaw = idxOrigem !== -1 ? (cols[idxOrigem] || '').trim() : '';
    const origem = comoConheceu || (origemRaw && origemRaw.toLowerCase() !== 'balcão' && origemRaw.toLowerCase() !== 'balcao' ? origemRaw : '');
    const nameNorm = normalizeHeader(nome);
    const nbKey = birthdate ? `${nameNorm}|${birthdate}` : '';

    let existingIdx = -1;
    let matchReason = '';
    if (pKey && phoneMap.has(pKey)) {
      existingIdx = phoneMap.get(pKey);
      matchReason = 'mesmo_telefone';
    } else if (cpf && cpf.length >= 11 && cpfMap.has(cpf)) {
      existingIdx = cpfMap.get(cpf);
      matchReason = 'mesmo_cpf';
    } else if (email && email.includes('@') && emailMap.has(email)) {
      existingIdx = emailMap.get(email);
      matchReason = 'mesmo_email';
    } else if (nbKey && nameBirthMap.has(nbKey)) {
      existingIdx = nameBirthMap.get(nbKey);
      matchReason = 'mesmo_nome_e_nascimento';
    }

    if (existingIdx !== -1) {
      const target = records[existingIdx];
      const prevName = target.name;
      target.name = preferBetterName(target.name, nome);
      target.avatar = target.name.charAt(0).toUpperCase() || 'U';
      if ((!target.phone || target.phone === '(00) 00000-0000') && phone !== '(00) 00000-0000') target.phone = phone;
      target.email = preferBetterEmail(target.email, email);
      if (!target.birthdate && birthdate) target.birthdate = birthdate;
      if (!target.instagram && instagram) target.instagram = instagram;
      if (!target.source && origem) target.source = origem;

      target._mergedFrom = target._mergedFrom || [prevName];
      target._mergedFrom.push(nome);

      mergedLogs.push({
        linha: i + 1,
        motivo: matchReason,
        nome_duplicado: nome,
        telefone: phone,
        email,
        nascimento: birthdate || '',
        unificado_com: target.name,
      });
      continue;
    }

    const idx = records.length;
    const payload = {
      name: nome,
      phone,
      email: email || '',
      birthdate,
      source: origem || null,
      instagram: instagram || '',
      status: 'ativo',
      avatar: nome.charAt(0).toUpperCase() || 'U',
      total_spent: 0,
      points: 0,
      ...(userId ? { user_id: userId } : {}),
    };
    records.push(payload);

    if (pKey) phoneMap.set(pKey, idx);
    if (cpf && cpf.length >= 11) cpfMap.set(cpf, idx);
    if (email && email.includes('@')) emailMap.set(email, idx);
    if (nbKey) nameBirthMap.set(nbKey, idx);
  }

  // Write duplicate report CSV + unified groups summary CSV
  const reportPath = path.resolve(process.cwd(), 'scripts', 'duplicados_trinks_relatorio.csv');
  const reportLines = ['linha;motivo;nome_duplicado;telefone;email;nascimento;unificado_com'];
  for (const m of mergedLogs) {
    reportLines.push(`${m.linha};${m.motivo};"${m.nome_duplicado}";"${m.telefone}";"${m.email}";"${m.nascimento}";"${m.unificado_com}"`);
  }
  fs.writeFileSync(reportPath, '\uFEFF' + reportLines.join('\n'), 'utf8');

  const unifiedPath = path.resolve(process.cwd(), 'scripts', 'duplicados_unificados_resultado.csv');
  const unifiedLines = ['nome_final;telefone;email_final;nascimento;nomes_encontrados_na_planilha'];
  for (const r of records) {
    if (r._mergedFrom && r._mergedFrom.length > 1) {
      unifiedLines.push(`"${r.name}";"${r.phone}";"${r.email}";"${r.birthdate || ''}";"${r._mergedFrom.join(' | ')}"`);
    }
    delete r._mergedFrom;
  }
  fs.writeFileSync(unifiedPath, '\uFEFF' + unifiedLines.join('\n'), 'utf8');

  console.log(`Resumo da leitura (${path.basename(resolved)}):`);
  console.log(`  - Linhas lidas: ${rawLines.length - 1 - headerIdx}`);
  console.log(`  - Ignorados (sem nome): ${skippedNoName}`);
  console.log(`  - Duplicados unificados: ${mergedLogs.length} (relatorio salvo em scripts/duplicados_trinks_relatorio.csv)`);
  console.log(`  - Clientes unicos prontos para importar: ${records.length}`);

  if (args['dry-run']) {
    console.log('Modo --dry-run ativo. Primeiros 5 registros:');
    console.log(JSON.stringify(records.slice(0, 5), null, 2));
    return;
  }

  const batchSize = 100;
  let inserted = 0;
  for (let i = 0; i < records.length; i += batchSize) {
    const chunk = records.slice(i, i + batchSize);
    const { error } = await supabase.from('clients').insert(chunk);
    if (error) {
      throw new Error(`Erro ao inserir lote ${i}-${i + chunk.length}: ${error.message}`);
    }
    inserted += chunk.length;
    console.log(`  Importados ${inserted}/${records.length}...`);
  }

  console.log(`Importacao concluida! ${inserted} clientes inseridos.`);
}

function parseLineOrCsv(line, delimiter) {
  return parseCsvLine(line, delimiter);
}

async function main() {
  loadDotEnv(path.resolve(process.cwd(), '.env'));
  const args = parseArgs(process.argv.slice(2));
  const command = args._[0] || 'status';

  const { supabase, mode, userId } = await createAuthenticatedClient(args);
  console.log(`Conectado ao Supabase (${mode}).`);

  if (command === 'status') {
    await cmdStatus(supabase);
  } else if (command === 'clear') {
    await cmdClear(supabase, args);
  } else if (command === 'import') {
    await cmdImport(supabase, args._[1], args, userId);
  } else {
    console.log('Comandos disponiveis: status | clear [--confirm] | import <arquivo.csv> [--dry-run]');
  }
}

main().catch((err) => {
  console.error('Erro:', err.message || err);
  process.exit(1);
});
