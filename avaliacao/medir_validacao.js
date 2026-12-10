// Mede o tempo da camada de validação para as 20 consultas de referência
import fs from 'node:fs';
import { carregarSchema } from '../src/schema.js';
import { validarSQL } from '../src/validador.js';
const schema = carregarSchema();
const qs = JSON.parse(fs.readFileSync(new URL('./perguntas.json', import.meta.url)));
for (const q of qs) validarSQL(q.sql_referencia, schema); // aquecimento
const tempos = [];
for (let i = 0; i < 50; i++) for (const q of qs) { const t = performance.now(); validarSQL(q.sql_referencia, schema); tempos.push(performance.now() - t); }
tempos.sort((a, b) => a - b);
console.log(JSON.stringify({ execucoes: tempos.length, media_ms: +(tempos.reduce((a, b) => a + b, 0) / tempos.length).toFixed(2), mediana_ms: +tempos[Math.floor(tempos.length / 2)].toFixed(2), max_ms: +tempos.at(-1).toFixed(2) }));
