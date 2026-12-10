// Configuração lida de variáveis de ambiente (ou de um arquivo .env simples).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

// Carrega .env da raiz do projeto, se existir (formato CHAVE=valor)
const arquivoEnv = path.join(RAIZ, '.env');
if (fs.existsSync(arquivoEnv)) {
  for (const linha of fs.readFileSync(arquivoEnv, 'utf8').split('\n')) {
    const m = linha.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m && process.env[m[1]] === undefined) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
  }
}

export const config = {
  porta: Number(process.env.PORT || 3000),
  bancoUrl: process.env.DATABASE_URL || 'postgres://relatorios_leitura:troque_esta_senha@127.0.0.1:5432/olist',
  llm: {
    provedor: (process.env.LLM_PROVIDER || 'gemini').toLowerCase(),
    modelo: process.env.LLM_MODEL || '',
    chave: process.env.LLM_API_KEY || '',
    urlBase: process.env.LLM_BASE_URL || '',
    temperatura: Number(process.env.LLM_TEMPERATURE || 0),
  },
  versaoPrompt: Number(process.env.PROMPT_VERSAO || 2),
  limites: {
    linhasMaximas: Number(process.env.MAX_ROWS || 1000),
    tempoMaximoMs: Number(process.env.STATEMENT_TIMEOUT_MS || 5000),
  },
};
