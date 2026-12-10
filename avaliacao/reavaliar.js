// Recalcula a acurácia de um arquivo de resultados já gerado, sem chamar o LLM de novo:
// reexecuta no banco as consultas salvas e compara com o gabarito usando o comparar.js atual.
// Uso: node avaliacao/reavaliar.js avaliacao/resultados/<arquivo>.json
import fs from 'node:fs';
import path from 'node:path';
import { RAIZ } from '../src/config.js';
import { carregarSchema } from '../src/schema.js';
import { executar, encerrar } from '../src/executor.js';
import { validarSQL } from '../src/validador.js';
import { resultadosEquivalentes } from './comparar.js';

const arquivo = process.argv[2];
const dados = JSON.parse(fs.readFileSync(arquivo, 'utf8'));
const schema = carregarSchema();
const perguntas = JSON.parse(fs.readFileSync(path.join(RAIZ, 'avaliacao', 'perguntas.json'), 'utf8'));
const referencia = {};
for (const q of perguntas) {
  const r = await executar(validarSQL(q.sql_referencia, schema).sql);
  referencia[q.id] = { campos: r.campos.map((c) => c.nome), linhas: r.linhas };
}
let mudou = 0;
for (const x of dados.registros) {
  if (!x.executou) continue;
  const r = await executar(x.sql);
  const correta = r.ok && resultadosEquivalentes(referencia[x.id].linhas, referencia[x.id].campos, r.linhas, r.campos.map((c) => c.nome));
  if (correta !== x.correta) { mudou++; console.log(`${x.repeticao} ${x.id}: ${x.correta} -> ${correta}`); }
  x.correta_original = x.correta;
  x.correta = correta;
}
function resumo(lista) {
  const n = lista.length;
  return {
    perguntas: n,
    acuracia_execucao: n ? +(100 * lista.filter((x) => x.correta).length / n).toFixed(1) : 0,
    consultas_validas: n ? +(100 * lista.filter((x) => x.executou).length / n).toFixed(1) : 0,
    bloqueadas_validacao: lista.filter((x) => x.etapa === 'validacao').length,
    erro_execucao: lista.filter((x) => x.etapa === 'execucao').length,
    tempo_medio_ms: n ? Math.round(lista.reduce((a, x) => a + x.tempo_total_ms, 0) / n) : 0,
  };
}
dados.geral_original = dados.geral;
dados.geral = resumo(dados.registros);
for (const nivel of ['Fácil', 'Médio', 'Difícil']) dados.por_nivel[nivel] = resumo(dados.registros.filter((x) => x.nivel === nivel));
dados.recalculado_em = new Date().toISOString();
const saida = arquivo.replace(/\.json$/, '_recalculado.json');
fs.writeFileSync(saida, JSON.stringify(dados, null, 2));
console.log(`${mudou} registro(s) mudaram. Antes: ${dados.geral_original.acuracia_execucao}% Depois: ${dados.geral.acuracia_execucao}% -> ${saida}`);
await encerrar();
