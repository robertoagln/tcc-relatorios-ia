// Executa as consultas de referência no banco, passando pela mesma validação do sistema,
// e salva os resultados que servem de gabarito para a avaliação.
// Também passa cada consulta pelo fluxo completo (com o provedor "manual") para testar
// a geração dos relatórios.
import fs from 'node:fs';
import path from 'node:path';
import { RAIZ } from '../src/config.js';
import { carregarSchema } from '../src/schema.js';
import { validarSQL } from '../src/validador.js';
import { executar, encerrar } from '../src/executor.js';
import { criarLLM } from '../src/llm.js';
import { responderPergunta } from '../src/pipeline.js';
import { escolherVisualizacao } from '../src/relatorio.js';

const schema = carregarSchema();
const perguntas = JSON.parse(fs.readFileSync(path.join(RAIZ, 'avaliacao', 'perguntas.json'), 'utf8'));
const pastaRel = path.join(RAIZ, 'docs', 'exemplos_relatorios');
fs.mkdirSync(pastaRel, { recursive: true });
const manual = criarLLM({ provedor: 'manual' });

const saida = [];
for (const q of perguntas) {
  const val = validarSQL(q.sql_referencia, schema);
  if (!val.ok) { saida.push({ id: q.id, validacao: val.motivo }); console.log(q.id, 'RECUSADA:', val.motivo); continue; }
  // mede o tempo de execução (média de 3 execuções, após uma de aquecimento)
  await executar(val.sql);
  const tempos = [];
  let r;
  for (let i = 0; i < 3; i++) { r = await executar(val.sql); tempos.push(r.ms); }
  if (!r.ok) { saida.push({ id: q.id, erro: r.erro }); console.log(q.id, 'ERRO:', r.erro); continue; }
  const fluxo = await responderPergunta(q.pergunta, { schema, llm: manual, respostaManual: '```sql\n' + q.sql_referencia + '\n```' });
  if (fluxo.ok) fs.writeFileSync(path.join(pastaRel, `${q.id}.html`), fluxo.html);
  const vis = escolherVisualizacao(r.campos, r.linhas);
  const ms = tempos.reduce((a, b) => a + b, 0) / tempos.length;
  saida.push({
    id: q.id, nivel: q.nivel, pergunta: q.pergunta,
    linhas: r.linhas.length, campos: r.campos.map((c) => c.nome), ms: Number(ms.toFixed(1)),
    visualizacao: vis.tipo, fluxo_ok: fluxo.ok,
    amostra: r.linhas.slice(0, 5),
    resultado: r.linhas,
  });
  console.log(`${q.id} ok | ${r.linhas.length} linhas | ${ms.toFixed(1)} ms | ${vis.tipo} | fluxo ${fluxo.ok ? 'ok' : fluxo.motivo}`);
}
fs.writeFileSync(path.join(RAIZ, 'avaliacao', 'gabarito_resultados.json'), JSON.stringify(saida, null, 2));
await encerrar();
