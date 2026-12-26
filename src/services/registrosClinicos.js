import { supabase, getCurrentUser } from '../lib/supabase';
import { fetchAllPages, todayBRT } from './supabaseService';

const origem = 'evelyn-v1';
const resumo = 'id,client_id,created_at,modelo:form_data->>modelo';

async function consultar(colunas, paciente, modelo) {
  const { data, error } = await fetchAllPages((inicio, fim) => {
    let query = supabase.from('anamneses').select(colunas).eq('form_data->>origem', origem);
    if (modelo) query = query.eq('client_id', paciente).eq('form_data->>modelo', modelo);
    return query.order('created_at', { ascending: false }).order('id').range(inicio, fim);
  }, modelo ? 20 : 500);
  if (error) throw error;
  return data;
}

export function carregarIndice() {
  return consultar(resumo);
}

export async function carregarRegistros(paciente, modelo) {
  const itens = await consultar('id,form_data', paciente, modelo);
  return itens.map(row => ({ ...row.form_data.registro, id: row.id }));
}

export async function carregarMapaPlano(paciente, id) {
  const { data, error } = await supabase.from('anamneses')
    .select('id,form_data')
    .eq('client_id', paciente)
    .eq('id', id)
    .eq('form_data->>origem', origem)
    .eq('form_data->>modelo', 'plano')
    .single();
  if (error) throw error;
  return { ...data.form_data.registro, id: data.id };
}

export async function inserirRegistro(paciente, modelo, config, registro) {
  const autor = await getCurrentUser();
  if (!autor?.id || !paciente) throw new Error('Sessão inválida');
  const categoria = config.documento ? 'documento' : modelo === 'plano' || registro.sessao ? 'evolucao' : 'clinica';
  const { data, error } = await supabase.from('anamneses').insert({
    id: registro.id,
    user_id: autor.id,
    client_id: paciente,
    data_preenchimento: todayBRT(),
    form_data: { origem, modelo, categoria, tipoFicha: config.tipo || config.nome, registro },
  }).select(resumo).single();
  if (error) throw error;
  return data;
}
