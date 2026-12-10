// Servidor web do protótipo (sem framework, só o módulo http do Node.js)
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { config, RAIZ } from './config.js';
import { carregarSchema } from './schema.js';
import { criarLLM } from './llm.js';
import { responderPergunta } from './pipeline.js';

const schema = carregarSchema();
let llm;
try {
  llm = criarLLM(config.llm);
} catch (e) {
  console.error(`Aviso: ${e.message} O servidor sobe, mas as perguntas vão falhar até a chave ser configurada.`);
  llm = { nome: 'nao-configurado', gerar: async () => { throw new Error('LLM não configurado (defina LLM_API_KEY).'); } };
}

const relatorios = new Map(); // id -> html (fica em memória)

function enviar(res, status, tipo, corpo) {
  res.writeHead(status, { 'content-type': tipo, 'x-content-type-options': 'nosniff' });
  res.end(corpo);
}

function lerCorpo(req) {
  return new Promise((ok, falha) => {
    let dados = '';
    req.on('data', (c) => { dados += c; if (dados.length > 10_000) { falha(new Error('Requisição muito grande')); req.destroy(); } });
    req.on('end', () => ok(dados));
  });
}

const servidor = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://localhost');
    if (req.method === 'GET' && url.pathname === '/') {
      return enviar(res, 200, 'text/html; charset=utf-8', fs.readFileSync(path.join(RAIZ, 'public', 'index.html')));
    }
    if (req.method === 'GET' && url.pathname.startsWith('/relatorio/')) {
      const html = relatorios.get(url.pathname.split('/')[2]);
      return html ? enviar(res, 200, 'text/html; charset=utf-8', html) : enviar(res, 404, 'text/plain; charset=utf-8', 'Relatório não encontrado');
    }
    if (req.method === 'POST' && url.pathname === '/api/perguntar') {
      const { pergunta } = JSON.parse((await lerCorpo(req)) || '{}');
      const r = await responderPergunta(String(pergunta ?? ''), { schema, llm });
      let idRelatorio;
      if (r.ok) {
        idRelatorio = crypto.randomUUID();
        relatorios.set(idRelatorio, r.html);
        if (relatorios.size > 200) relatorios.delete(relatorios.keys().next().value);
      }
      console.log(`[${new Date().toISOString()}] ${r.etapa} | ${pergunta}`);
      return enviar(res, 200, 'application/json; charset=utf-8', JSON.stringify({
        ok: r.ok, etapa: r.etapa, motivo: r.motivo, sql: r.sql ?? r.sqlGerado, linhas: r.linhas?.length, relatorio: idRelatorio && `/relatorio/${idRelatorio}`, tempos: r.tempos,
      }));
    }
    if (req.method === 'GET' && url.pathname === '/api/saude') {
      return enviar(res, 200, 'application/json', JSON.stringify({ ok: true, llm: llm.nome }));
    }
    enviar(res, 404, 'text/plain; charset=utf-8', 'Não encontrado');
  } catch (e) {
    enviar(res, 500, 'application/json; charset=utf-8', JSON.stringify({ ok: false, motivo: 'Erro interno: ' + e.message }));
  }
});

servidor.listen(config.porta, () => console.log(`Protótipo rodando em http://localhost:${config.porta} (LLM: ${llm.nome})`));
