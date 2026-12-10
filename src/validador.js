// Camada de validação: decide se o SQL gerado pelo LLM pode ser executado.
// Funciona fora do modelo e é independente dele (seção 2.4 do TC). A regra geral é
// "na dúvida, bloqueia": qualquer coisa que não seja reconhecida como uma consulta
// de leitura sobre as tabelas permitidas é recusada.
import pkg from 'node-sql-parser';

const { Parser } = pkg;
const parser = new Parser();
const OPCOES = { database: 'PostgresQL' };

// Palavras que nunca podem aparecer numa consulta de leitura
const PALAVRAS_PROIBIDAS = [
  'INSERT', 'UPDATE', 'DELETE', 'MERGE', 'UPSERT', 'DROP', 'ALTER', 'CREATE', 'TRUNCATE', 'RENAME',
  'GRANT', 'REVOKE', 'COPY', 'VACUUM', 'ANALYZE', 'CLUSTER', 'REINDEX', 'REFRESH', 'CALL', 'DO',
  'EXECUTE', 'PREPARE', 'DEALLOCATE', 'LISTEN', 'NOTIFY', 'UNLISTEN', 'LOCK', 'SET', 'RESET',
  'COMMENT', 'SECURITY', 'IMPORT', 'INTO', 'LOAD', 'DISCARD', 'CHECKPOINT',
];

// Funções que a consulta pode usar (lista de permitidas: o que não está aqui é bloqueado)
const FUNCOES_PERMITIDAS = new Set([
  'count', 'sum', 'avg', 'min', 'max', 'round', 'trunc', 'abs', 'ceil', 'ceiling', 'floor', 'power', 'sqrt',
  'coalesce', 'nullif', 'greatest', 'least',
  'date_trunc', 'date_part', 'extract', 'to_char', 'to_date', 'make_date', 'age', 'now', 'current_date', 'date',
  'upper', 'lower', 'initcap', 'trim', 'length', 'concat', 'substring', 'substr', 'replace', 'split_part',
  'position', 'left', 'right',
  'rank', 'dense_rank', 'row_number', 'ntile', 'lag', 'lead', 'first_value', 'last_value',
  'percent_rank', 'cume_dist',
  'string_agg', 'stddev', 'stddev_samp', 'stddev_pop', 'variance', 'percentile_cont', 'percentile_disc',
  'mode', 'bool_and', 'bool_or', 'every',
]);

function recusar(motivo) {
  return { ok: false, motivo };
}

// Remove literais de texto para que as checagens não sejam enganadas pelo conteúdo deles
function semLiterais(sql) {
  return sql.replace(/'(?:[^']|'')*'/g, "''");
}

function nomeDaFuncao(no) {
  if (no.type === 'aggr_func' || no.type === 'window_func') return { partes: 1, nome: String(no.name).toLowerCase() };
  const partes = no.name?.name ?? [];
  return { partes: partes.length, nome: partes.map((p) => p.value).join('.').toLowerCase() };
}

function nomeDaColuna(no) {
  const c = no.column;
  if (typeof c === 'string') return c;
  return c?.expr?.value ?? '';
}

// Percorre o AST juntando tabelas, colunas, funções, apelidos e CTEs
function coletar(no, acc) {
  if (Array.isArray(no)) { no.forEach((x) => coletar(x, acc)); return; }
  if (!no || typeof no !== 'object') return;

  if (no.type === 'select' && no.into && no.into.expr) acc.into = true;
  if (no.type && no.type !== 'select' && ['insert', 'update', 'delete', 'replace', 'create', 'drop', 'alter'].includes(no.type)) acc.outros.add(no.type);

  if (no.type === 'select') {
    for (const w of no.with ?? []) acc.ctes.add(String(w.name?.value ?? w.name).toLowerCase());
    for (const col of Array.isArray(no.columns) ? no.columns : []) if (col.as) acc.apelidos.add(String(col.as).toLowerCase());
    for (const f of no.from ?? []) {
      if (f.table) acc.tabelas.push({ db: f.db, tabela: String(f.table).toLowerCase() });
      if (f.as && f.table) acc.apelidosTabela.set(String(f.as).toLowerCase(), String(f.table).toLowerCase());
      if (f.expr?.ast && f.as) acc.derivadas.add(String(f.as).toLowerCase());
    }
  }
  if (no.type === 'column_ref') acc.colunas.push({ tabela: no.table ? String(no.table).toLowerCase() : null, coluna: nomeDaColuna(no).toLowerCase() });
  if (no.type === 'function' || no.type === 'aggr_func' || no.type === 'window_func') acc.funcoes.push(nomeDaFuncao(no));

  for (const v of Object.values(no)) coletar(v, acc);
}

export function validarSQL(sql, schema, { linhasMaximas = 1000 } = {}) {
  if (!sql || !sql.trim()) return recusar('O modelo não gerou uma consulta para essa pergunta.');
  let texto = sql.trim().replace(/;\s*$/, '');
  const limpo = semLiterais(texto);

  // 1. Checagens de texto (antes de interpretar a consulta)
  if (/--|\/\*/.test(limpo)) return recusar('Comentários não são permitidos na consulta.');
  if (limpo.includes(';')) return recusar('Só é permitida uma instrução por consulta.');
  if (limpo.includes('$')) return recusar('Uso de caractere não permitido ($).');
  const proibida = PALAVRAS_PROIBIDAS.find((p) => new RegExp(`\\b${p}\\b`, 'i').test(limpo));
  if (proibida) return recusar(`Comando não permitido na consulta: ${proibida}.`);
  if (!/^\s*(SELECT|WITH)\b/i.test(limpo)) return recusar('A consulta precisa começar com SELECT.');

  // 2. Interpretação da consulta (se o parser não entender, bloqueia)
  let ast;
  try {
    ast = parser.astify(texto, OPCOES);
  } catch {
    return recusar('Consulta fora do formato aceito pelo validador.');
  }
  if (Array.isArray(ast)) {
    if (ast.length !== 1) return recusar('Só é permitida uma instrução por consulta.');
    [ast] = ast;
  }
  if (ast.type !== 'select') return recusar(`Apenas consultas SELECT são permitidas (recebido: ${ast.type}).`);

  const acc = { tabelas: [], colunas: [], funcoes: [], apelidos: new Set(), apelidosTabela: new Map(), ctes: new Set(), derivadas: new Set(), outros: new Set(), into: false };
  coletar(ast, acc);
  if (acc.into) return recusar('SELECT INTO não é permitido.');
  if (acc.outros.size) return recusar(`Comando não permitido dentro da consulta: ${[...acc.outros].join(', ')}.`);

  // 3. Tabelas: só as do schema curado (ou CTEs definidas na própria consulta)
  const permitidas = schema.permitidas;
  for (const { db, tabela } of acc.tabelas) {
    if (db && String(db).toLowerCase() !== 'public') return recusar(`Acesso a outro schema não é permitido: ${db}.`);
    if (!permitidas.has(tabela) && !acc.ctes.has(tabela)) return recusar(`Tabela não permitida: ${tabela}.`);
  }

  // 4. Colunas: precisam existir na tabela citada, ou ser apelidos definidos na consulta
  const todasColunas = new Set([...permitidas.values()].flatMap((s) => [...s]));
  const nomesDeConsulta = new Set([...acc.ctes, ...acc.derivadas]);
  for (const { tabela, coluna } of acc.colunas) {
    if (coluna === '*' || coluna === '') continue;
    if (tabela) {
      if (nomesDeConsulta.has(tabela)) continue;
      const real = permitidas.has(tabela) ? tabela : acc.apelidosTabela.get(tabela);
      if (!real) return recusar(`Tabela não permitida: ${tabela}.`);
      if (!permitidas.has(real)) {
        if (acc.ctes.has(real)) continue;
        return recusar(`Tabela não permitida: ${real}.`);
      }
      if (!permitidas.get(real).has(coluna)) return recusar(`Coluna inexistente: ${tabela}.${coluna}.`);
    } else if (!todasColunas.has(coluna) && !acc.apelidos.has(coluna)) {
      return recusar(`Coluna inexistente: ${coluna}.`);
    }
  }

  // 5. Funções: só as da lista de permitidas
  for (const { partes, nome } of acc.funcoes) {
    if (partes > 1) return recusar(`Função não permitida: ${nome}.`);
    if (!FUNCOES_PERMITIDAS.has(nome)) return recusar(`Função não permitida: ${nome}.`);
  }

  // 6. Limite de linhas
  const limite = ast.limit?.value?.[0]?.value;
  if (limite !== undefined) {
    if (Number(limite) > linhasMaximas) return recusar(`O limite de linhas não pode passar de ${linhasMaximas}.`);
  } else {
    texto = `${texto}\nLIMIT ${linhasMaximas}`;
  }

  return {
    ok: true,
    sql: texto,
    tabelas: [...new Set(acc.tabelas.map((t) => t.tabela))],
    funcoes: [...new Set(acc.funcoes.map((f) => f.nome))],
  };
}
