// Lê avaliacao/sus_respostas.csv e calcula a pontuação SUS de cada participante e a média.
// Formato do CSV (separado por ponto e vírgula, uma linha por participante):
// participante;perfil;tarefas_concluidas;q1;q2;q3;q4;q5;q6;q7;q8;q9;q10
// Respostas de 1 (discordo totalmente) a 5 (concordo totalmente).
import fs from 'node:fs';
import path from 'node:path';
import { RAIZ } from '../src/config.js';
import { calcularSUS } from './sus.js';

const arquivo = path.join(RAIZ, 'avaliacao', process.argv[2] || 'sus_respostas.csv');
const linhas = fs.readFileSync(arquivo, 'utf8').split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
const dados = linhas.slice(1).map((l) => l.split(';'));
if (!dados.length) { console.log('Nenhum participante no arquivo', arquivo); process.exit(0); }

const fmt = (n) => n.toFixed(1).replace('.', ',');
const res = dados.map((c) => ({ participante: c[0], perfil: c[1], tarefas: c[2], sus: calcularSUS(c.slice(3, 13)) }));
const media = res.reduce((a, r) => a + r.sus, 0) / res.length;
const dp = Math.sqrt(res.reduce((a, r) => a + (r.sus - media) ** 2, 0) / Math.max(1, res.length - 1));

const saida = ['Participante | Perfil | Tarefas concluídas | Pontuação SUS', '---|---|---|---']
  .concat(res.map((r) => `${r.participante} | ${r.perfil} | ${r.tarefas} | ${fmt(r.sus)}`))
  .concat([`Média | | | ${fmt(media)}`, `Desvio padrão | | | ${fmt(dp)}`,
    `Menor | | | ${fmt(Math.min(...res.map((r) => r.sus)))}`, `Maior | | | ${fmt(Math.max(...res.map((r) => r.sus)))}`]);
fs.mkdirSync(path.join(RAIZ, 'avaliacao', 'resultados'), { recursive: true });
fs.writeFileSync(path.join(RAIZ, 'avaliacao', 'resultados', 'SUS_PARA_O_TC.md'), saida.join('\n') + '\n');
console.log(saida.join('\n'));
