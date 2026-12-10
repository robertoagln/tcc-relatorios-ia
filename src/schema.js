// Carrega a curadoria do schema e monta a lista de tabelas e colunas permitidas.
import fs from 'node:fs';
import path from 'node:path';
import { RAIZ } from './config.js';

export function carregarSchema(arquivo = path.join(RAIZ, 'curadoria', 'schema_curado.json')) {
  const schema = JSON.parse(fs.readFileSync(arquivo, 'utf8'));
  const tabelas = new Map();
  for (const [nome, info] of Object.entries(schema.tabelas)) {
    tabelas.set(nome.toLowerCase(), new Set(Object.keys(info.colunas).map((c) => c.toLowerCase())));
  }
  return { ...schema, permitidas: tabelas };
}

// Texto do schema que vai no prompt: tabelas, colunas com descrição e relacionamentos
export function schemaParaTexto(schema) {
  const partes = [];
  for (const [nome, info] of Object.entries(schema.tabelas)) {
    partes.push(`Tabela ${nome}: ${info.descricao}`);
    for (const [col, desc] of Object.entries(info.colunas)) partes.push(`  - ${nome}.${col}: ${desc}`);
  }
  partes.push('', 'Relacionamentos:');
  for (const r of schema.relacionamentos) partes.push(`  - ${r}`);
  return partes.join('\n');
}
