// Avaliação da acurácia de execução (Execution Accuracy).
// Para cada pergunta: envia ao sistema, executa o SQL gerado e compara o resultado com o
// resultado da consulta de referência.
//
// Uso:
//   LLM_PROVIDER=gemini LLM_API_KEY=... node avaliacao/avaliar.js            (com curadoria)
//   LLM_PROVIDER=gemini LLM_API_KEY=... node avaliacao/avaliar.js --sem-curadoria
//   node avaliacao/avaliar.js --gabarito   (teste do próprio script: o "modelo" devolve o gabarito, tem que dar 100%)
//   opcional: --repeticoes 3   (roda cada pergunta 3 vezes para medir variação)
import fs from 'node:fs';
import path from 'node:path';
import { RAIZ, config } from '../src/config.js';
import { carregarSchema } from '../src/schema.js';
import { criarLLM } from '../src/llm.js';
import { responderPergunta } from '../src/pipeline.js';
import { executar, encerrar } from '../src/executor.js';
import { validarSQL } from '../src/validador.js';
import { resultadosEquivalentes } from './comparar.js';

const args = process.argv.slice(2);
const modoGabarito = args.includes('--gabarito');
const usarCuradoria = !args.includes('--sem-curadoria');
const iRep = args.indexOf('--repeticoes');
const repeticoes = iRep >= 0 ? Number(args[iRep + 1]) : 1;
const iVer = args.indexOf('--versao');
const versao = iVer >= 0 ? Number(args[iVer + 1]) : config.versaoPrompt;
const conjuntoNovas = args.includes('--novas');

const schema = carregarSchema();
const perguntas = JSON.parse(fs.readFileSync(path.join(RAIZ, 'avaliacao', conjuntoNovas ? 'perguntas_novas.json' : 'perguntas.json'), 'utf8'));
const llm = modoGabarito ? criarLLM({ provedor: 'manual' }) : criarLLM(config.llm);

// resultados de referência
const referencia = {};
for (const q of perguntas) {
  const r = await executar(validarSQL(q.sql_referencia, schema).sql);
  referencia[q.id] = { campos: r.campos.map((c) => c.nome), linhas: r.linhas };
}

const registros = [];
for (let rep = 1; rep <= repeticoes; rep++) {
  for (const q of perguntas) {
    const inicio = performance.now();
    const r = await responderPergunta(q.pergunta, {
      schema, llm, usarCuradoria, gerarHTML: false, versao,
      respostaManual: modoGabarito ? '```sql\n' + q.sql_referencia + '\n```' : undefined,
    });
    const tempoTotal = performance.now() - inicio;
    let correta = false;
    if (r.ok) {
      const ref = referencia[q.id];
      correta = resultadosEquivalentes(ref.linhas, ref.campos, r.linhas, r.campos.map((c) => c.nome));
    }
    registros.push({
      repeticao: rep, id: q.id, nivel: q.nivel, etapa: r.etapa, executou: r.ok, correta,
      motivo: r.motivo ?? '', sql: r.sql ?? r.sqlGerado ?? '', correcoes: r.correcoes ?? 0, sql_inicial: r.sqlGerado ?? '', tempo_total_ms: Math.round(tempoTotal), tempo_llm_ms: Math.round(r.tempos?.llmMs ?? 0),
    });
    console.log(`[${rep}] ${q.id} ${r.ok ? (correta ? 'CORRETA' : 'resultado diferente') : 'falhou em ' + r.etapa}`);
    if (!modoGabarito) await new Promise((ok) => setTimeout(ok, Number(process.env.LLM_PAUSA_MS || 7000))); // respeita o limite da camada gratuita (cerca de 10 por minuto)
  }
}

// Resumo
function resumo(lista) {
  const n = lista.length;
  return {
    perguntas: n,
    acuracia_execucao: n ? +(100 * lista.filter((x) => x.correta).length / n).toFixed(1) : 0,
    consultas_validas: n ? +(100 * lista.filter((x) => x.executou).length / n).toFixed(1) : 0,
    bloqueadas_validacao: lista.filter((x) => x.etapa === 'validacao').length,
    erro_execucao: lista.filter((x) => x.etapa === 'execucao').length,
    tempo_medio_ms: n ? Math.round(lista.reduce((a, x) => a + x.tempo_total_ms, 0) / n) : 0,
    autocorrecoes: lista.filter((x) => x.correcoes > 0).length,
    corretas_apos_autocorrecao: lista.filter((x) => x.correcoes > 0 && x.correta).length,
  };
}
const porNivel = {};
for (const nivel of ['Fácil', 'Médio', 'Difícil']) porNivel[nivel] = resumo(registros.filter((x) => x.nivel === nivel));
const final = { modelo: llm.nome, curadoria: usarCuradoria, versao, conjunto: conjuntoNovas ? 'novas' : 'original', repeticoes, data: new Date().toISOString(), geral: resumo(registros), por_nivel: porNivel, registros };

const nome = modoGabarito ? `teste_gabarito${conjuntoNovas ? '_novas' : ''}` : `${llm.nome.replace(/[^\w.-]+/g, '_')}_${usarCuradoria ? 'com' : 'sem'}_curadoria_v${versao}${conjuntoNovas ? '_novas' : ''}`;
fs.mkdirSync(path.join(RAIZ, 'avaliacao', 'resultados'), { recursive: true });
fs.writeFileSync(path.join(RAIZ, 'avaliacao', 'resultados', `${nome}.json`), JSON.stringify(final, null, 2));
const csv = ['repeticao;id;nivel;etapa;executou;correta;tempo_total_ms;motivo'].concat(
  registros.map((x) => [x.repeticao, x.id, x.nivel, x.etapa, x.executou, x.correta, x.tempo_total_ms, `"${x.motivo.replace(/"/g, '""')}"`].join(';')),
);
fs.writeFileSync(path.join(RAIZ, 'avaliacao', 'resultados', `${nome}.csv`), csv.join('\n'));
console.log('\nResumo geral:', final.geral);
console.log('Por nível:', porNivel);
await encerrar();
