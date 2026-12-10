// Diagnóstico rápido: faz uma chamada ao LLM configurado no .env e grava o resultado
// em avaliacao/resultados/diagnostico_llm.txt (a chave nunca é gravada).
import fs from 'node:fs';
import path from 'node:path';
import { RAIZ, config } from '../src/config.js';
import { criarLLM } from '../src/llm.js';

const linhas = [];
const chave = config.llm.chave;
const limpar = (t) => String(t).split(chave || '\u0000').join('***');
linhas.push(`data: ${new Date().toISOString()}`);
linhas.push(`provedor: ${config.llm.provedor} | modelo: ${config.llm.modelo || '(padrão)'} | chave configurada: ${chave ? 'sim, ' + chave.length + ' caracteres' : 'NÃO'}`);
const candidatos = process.argv.slice(2).length ? process.argv.slice(2) : [config.llm.modelo];
for (const modelo of candidatos) {
  try {
    const llm = criarLLM({ ...config.llm, modelo });
    const inicio = Date.now();
    const r = await llm.gerar('Responda apenas com a palavra OK.');
    linhas.push(`${modelo}: CHAMADA OK em ${Date.now() - inicio} ms. Resposta: ${limpar(r).slice(0, 60).trim()}`);
  } catch (e) {
    linhas.push(`${modelo}: ERRO ${limpar(e.message).slice(0, 220).replace(/\s+/g, ' ')}`);
  }
}
if (config.llm.provedor === 'gemini' && chave) {
  try {
    const resp = await fetch(`https://generativelanguage.googleapis.com/v1beta/models?pageSize=200&key=${encodeURIComponent(chave)}`);
    const dados = await resp.json();
    const nomes = (dados.models || []).filter((m) => (m.supportedGenerationMethods || []).includes('generateContent')).map((m) => m.name.replace('models/', ''));
    linhas.push(`modelos disponíveis para esta chave (${nomes.length}): ${nomes.join(', ')}`);
    if (!resp.ok) linhas.push('erro ao listar modelos: ' + limpar(JSON.stringify(dados).slice(0, 300)));
  } catch (e) {
    linhas.push('erro ao listar modelos: ' + limpar(e.message));
  }
}
fs.mkdirSync(path.join(RAIZ, 'avaliacao', 'resultados'), { recursive: true });
fs.writeFileSync(path.join(RAIZ, 'avaliacao', 'resultados', 'diagnostico_llm.txt'), linhas.join('\n') + '\n');
console.log(linhas.join('\n'));
