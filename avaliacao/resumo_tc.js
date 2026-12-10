// Junta os resultados da avaliação com e sem curadoria e gera os números prontos para o TC
// (Tabela 6 da seção 5.3) em avaliacao/resultados/RESUMO_PARA_O_TC.md.
import fs from 'node:fs';
import path from 'node:path';
import { RAIZ } from '../src/config.js';

const pasta = path.join(RAIZ, 'avaliacao', 'resultados');
const arquivos = fs.readdirSync(pasta).filter((f) => f.endsWith('.json') && f !== 'teste_gabarito.json');
function ultimo(sufixo) {
  const lista = arquivos.filter((f) => f.endsWith(sufixo)).map((f) => JSON.parse(fs.readFileSync(path.join(pasta, f), 'utf8')));
  return lista.sort((a, b) => a.data.localeCompare(b.data)).pop();
}
const com = ultimo('_com_curadoria.json');
const sem = ultimo('_sem_curadoria.json');
if (!com && !sem) { console.log('Rode antes: npm run avaliar:completo'); process.exit(1); }

const pct = (v) => (v === undefined ? 'não rodado' : `${String(v).replace('.', ',')}%`);
const seg = (ms) => (ms === undefined ? 'não rodado' : `${(ms / 1000).toFixed(1).replace('.', ',')} s`);
const g = (r, k) => r?.geral?.[k];
const n = (r, nivel) => r?.por_nivel?.[nivel]?.acuracia_execucao;
const total = (r) => r?.registros?.length;

const linhas = [
  `Modelo: ${com?.modelo ?? sem?.modelo} | repetições: ${com?.repeticoes ?? sem?.repeticoes} | data: ${(com?.data ?? sem?.data).slice(0, 10)}`,
  '',
  'Tabela 6: Métrica | Com curadoria | Sem curadoria',
  `Acurácia de execução geral | ${pct(g(com, 'acuracia_execucao'))} | ${pct(g(sem, 'acuracia_execucao'))}`,
  `Acurácia nas perguntas fáceis | ${pct(n(com, 'Fácil'))} | ${pct(n(sem, 'Fácil'))}`,
  `Acurácia nas perguntas médias | ${pct(n(com, 'Médio'))} | ${pct(n(sem, 'Médio'))}`,
  `Acurácia nas perguntas difíceis | ${pct(n(com, 'Difícil'))} | ${pct(n(sem, 'Difícil'))}`,
  `Consultas que executaram sem erro | ${pct(g(com, 'consultas_validas'))} | ${pct(g(sem, 'consultas_validas'))}`,
  `Consultas bloqueadas pela validação | ${g(com, 'bloqueadas_validacao') ?? 'não rodado'} de ${total(com) ?? '-'} | ${g(sem, 'bloqueadas_validacao') ?? 'não rodado'} de ${total(sem) ?? '-'}`,
  `Consultas com erro na execução | ${g(com, 'erro_execucao') ?? 'não rodado'} de ${total(com) ?? '-'} | ${g(sem, 'erro_execucao') ?? 'não rodado'} de ${total(sem) ?? '-'}`,
  `Tempo médio de resposta | ${seg(g(com, 'tempo_medio_ms'))} | ${seg(g(sem, 'tempo_medio_ms'))}`,
  '',
];

// Detalhe por pergunta: quantas repetições acertaram e por que falharam
for (const [nome, r] of [['COM curadoria', com], ['SEM curadoria', sem]]) {
  if (!r) continue;
  linhas.push(`Perguntas com erro (${nome}):`);
  const ids = [...new Set(r.registros.map((x) => x.id))];
  for (const id of ids) {
    const regs = r.registros.filter((x) => x.id === id);
    const certas = regs.filter((x) => x.correta).length;
    if (certas === regs.length) continue;
    const motivos = regs.filter((x) => !x.correta).map((x) => (x.executou ? 'resultado diferente' : `falhou em ${x.etapa}: ${x.motivo}`));
    linhas.push(`- ${id}: ${certas} de ${regs.length} certas. ${[...new Set(motivos)].join(' / ')}`);
    const exemplo = regs.find((x) => !x.correta && x.sql);
    if (exemplo) linhas.push('  SQL gerado: ' + exemplo.sql.replace(/\s+/g, ' ').slice(0, 400));
  }
  linhas.push('');
}
fs.writeFileSync(path.join(pasta, 'RESUMO_PARA_O_TC.md'), linhas.join('\n'));
console.log(linhas.join('\n'));
