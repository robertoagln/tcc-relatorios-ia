// Mede, no computador onde for executado, o tempo das 20 consultas de referência no banco
// (mesmo método da Tabela 4: uma execução de aquecimento e média de 3) e o tempo da camada
// de validação (20 consultas x 50 vezes). Não altera o gabarito: grava em resultados/tempos_pc.json
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { RAIZ } from '../src/config.js';
import { carregarSchema } from '../src/schema.js';
import { validarSQL } from '../src/validador.js';
import { executar, encerrar } from '../src/executor.js';

const schema = carregarSchema();
const perguntas = JSON.parse(fs.readFileSync(path.join(RAIZ, 'avaliacao', 'perguntas.json'), 'utf8'));
const banco = [];
for (const q of perguntas) {
  const val = validarSQL(q.sql_referencia, schema);
  if (!val.ok) { banco.push({ id: q.id, erro: val.motivo }); continue; }
  await executar(val.sql);
  const tempos = [];
  let r;
  for (let i = 0; i < 3; i++) { r = await executar(val.sql); tempos.push(r.ms); }
  const ms = tempos.reduce((a, b) => a + b, 0) / tempos.length;
  banco.push({ id: q.id, ok: r.ok, linhas: r.ok ? r.linhas.length : null, ms: Number(ms.toFixed(1)) });
  console.log(q.id, r.ok ? 'ok' : r.erro, ms.toFixed(1), 'ms');
}
for (const q of perguntas) validarSQL(q.sql_referencia, schema);
const tv = [];
for (let i = 0; i < 50; i++) for (const q of perguntas) { const t = performance.now(); validarSQL(q.sql_referencia, schema); tv.push(performance.now() - t); }
tv.sort((a, b) => a - b);
const media = tv.reduce((a, b) => a + b, 0) / tv.length;
const dp = Math.sqrt(tv.reduce((a, b) => a + (b - media) ** 2, 0) / (tv.length - 1));
const validacao = { execucoes: tv.length, media_ms: +media.toFixed(3), dp_ms: +dp.toFixed(3), mediana_ms: +tv[Math.floor(tv.length / 2)].toFixed(3), min_ms: +tv[0].toFixed(3), max_ms: +tv.at(-1).toFixed(3) };
console.log('validacao', JSON.stringify(validacao));
const maquina = { cpu: os.cpus()[0]?.model, nucleos: os.cpus().length, memoria_gb: +(os.totalmem() / 1024 ** 3).toFixed(1), so: `${os.type()} ${os.release()}`, node: process.version };
const ver = await executar('SELECT version() AS v');
maquina.postgres = ver.ok ? ver.linhas[0].v : ver.erro;
fs.writeFileSync(path.join(RAIZ, 'avaliacao', 'resultados', 'tempos_pc.json'), JSON.stringify({ data: new Date().toISOString(), maquina, banco, validacao }, null, 2));
console.log(JSON.stringify(maquina));
await encerrar();
