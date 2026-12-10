// Execução da consulta aprovada: transação somente leitura, tempo máximo e usuário sem
// permissão de escrita (três barreiras que não dependem do validador).
import pg from 'pg';
import { config } from './config.js';

// NUMERIC e BIGINT chegam como texto por padrão; converte para número
pg.types.setTypeParser(1700, (v) => (v === null ? null : Number(v)));
pg.types.setTypeParser(20, (v) => (v === null ? null : Number(v)));
// TIMESTAMP sem fuso: interpreta como UTC para não deslocar datas (ex.: início do mês)
pg.types.setTypeParser(1114, (v) => (v === null ? null : new Date(`${v.replace(' ', 'T')}Z`)));

let pool;
export function obterPool() {
  if (!pool) pool = new pg.Pool({ connectionString: config.bancoUrl, max: 4 });
  return pool;
}

const TIPOS = { 1082: 'data', 1114: 'data', 1184: 'data', 20: 'numero', 21: 'numero', 23: 'numero', 700: 'numero', 701: 'numero', 1700: 'numero' };

export async function executar(sql, { tempoMaximoMs = config.limites.tempoMaximoMs } = {}) {
  const cliente = await obterPool().connect();
  const inicio = performance.now();
  try {
    await cliente.query('BEGIN READ ONLY');
    await cliente.query(`SET LOCAL statement_timeout = ${Number(tempoMaximoMs)}`);
    const r = await cliente.query(sql);
    await cliente.query('ROLLBACK');
    return {
      ok: true,
      campos: r.fields.map((f) => ({ nome: f.name, tipo: TIPOS[f.dataTypeID] ?? 'texto' })),
      linhas: r.rows,
      ms: performance.now() - inicio,
    };
  } catch (e) {
    await cliente.query('ROLLBACK').catch(() => {});
    return { ok: false, erro: e.message, ms: performance.now() - inicio };
  } finally {
    cliente.release();
  }
}

export async function encerrar() {
  if (pool) await pool.end();
  pool = undefined;
}
