// Geração do relatório em HTML, CSS e JavaScript a partir do resultado da consulta.
// A forma de exibição é escolhida pelo formato do resultado (seção 2.5 do TC):
//   indicador -> uma linha com valores numéricos
//   linha     -> primeira coluna é data e há coluna numérica (evolução no tempo)
//   barras    -> primeira coluna é texto e há coluna numérica, até 30 linhas (comparação)
//   tabela    -> demais casos
// Com exceção do indicador, a tabela sempre aparece, para o usuário conferir os números.
//
// Versão 2 (após a avaliação heurística, seção 5.4 do TC):
//   - códigos do banco viram nomes legíveis (categorias, status e formas de pagamento);
//   - títulos das colunas com acento; valores em reais com R$; percentuais com %;
//   - casas decimais padronizadas; eixo dos gráficos começa no zero;
//   - aviso quando a pergunta não informou período.
//
// Ajustes finais:
//   - colunas de ano e mês aparecem sem separador de milhar (2018, e não 2.018) e podem virar o eixo do gráfico;
//   - a base da Olist não guarda nomes de produtos, clientes e vendedores, só códigos: eles aparecem
//     encurtados (com o código completo ao passar o mouse e no CSV) e o relatório avisa o usuário.

import fs from 'node:fs';
import path from 'node:path';
import { RAIZ } from './config.js';

const SEM_VALOR = 'Sem informação';
const PERIODO_BASE = 'pedidos de setembro de 2016 a outubro de 2018';

let nomes = { valores: {}, palavras_colunas: {} };
try {
  nomes = JSON.parse(fs.readFileSync(path.join(RAIZ, 'curadoria', 'nomes_exibicao.json'), 'utf8'));
} catch { /* sem nomes de exibição: mostra os valores do banco */ }

// O Chart.js é embutido na própria página quando está instalado, para o relatório
// funcionar mesmo sem internet (o arquivo pode ser salvo e enviado). Se não estiver, usa a CDN.
let chartJsInline = null;
try {
  chartJsInline = fs.readFileSync(path.join(RAIZ, 'node_modules', 'chart.js', 'dist', 'chart.umd.min.js'), 'utf8');
} catch { /* usa a CDN */ }

// Coluna numérica que representa um período (ano ou mês) e serve de rótulo, não de valor
function ehPeriodo(c) {
  return c.tipo === 'numero' && ['ano', 'mes'].includes(tipoNumero(c.nome));
}

export function escolherVisualizacao(campos, linhas) {
  const numericas = campos.filter((c) => c.tipo === 'numero');
  if (campos.length >= 2 && linhas.length >= 2 && ehPeriodo(campos[0])) {
    const valor = campos.slice(1).find((c) => c.tipo === 'numero' && !ehPeriodo(c));
    if (valor && linhas.length <= 30) return { tipo: 'barras', rotulo: campos[0].nome, valor: valor.nome };
  }
  if (linhas.length === 1 && campos.length === 1 && numericas.length === 1) return { tipo: 'indicador' };
  if (linhas.length === 1 && numericas.length >= 1 && numericas.length === campos.length) return { tipo: 'indicador' };
  if (campos.length >= 2 && linhas.length >= 2 && numericas.length >= 1) {
    const rotulo = campos[0];
    const valor = numericas.find((c) => c !== rotulo) ?? numericas[0];
    if (rotulo.tipo === 'data') return { tipo: 'linha', rotulo: rotulo.nome, valor: valor.nome };
    if (rotulo.tipo === 'texto' && linhas.length <= 30) return { tipo: 'barras', rotulo: rotulo.nome, valor: valor.nome };
  }
  return { tipo: 'tabela' };
}

function esc(v) {
  return String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

// Tipo de valor numérico pelo nome da coluna (os nomes vêm da consulta, conforme a regra 4 do prompt)
export function tipoNumero(nomeColuna) {
  const n = String(nomeColuna).toLowerCase();
  if (/^(ano|year)(_|$)/.test(n)) return 'ano';
  if (/^(mes|month)(_|$)/.test(n)) return 'mes';
  if (/(percentual|porcentagem|pct|proporcao)/.test(n)) return 'percentual';
  if (/(quantidade|qtd|numero|parcela|pedidos|itens|clientes|avaliacoes|dias|nota)/.test(n)) return 'numero';
  if (/(faturamento|valor|ticket|frete|preco|receita|pago|gasto|custo)/.test(n)) return 'moeda';
  return 'numero';
}

// Título da coluna: troca _ por espaço, coloca os acentos das palavras conhecidas e a inicial maiúscula
export function rotuloLegivel(nome) {
  const palavras = String(nome).toLowerCase().split('_').filter(Boolean)
    .map((p) => nomes.palavras_colunas[p] ?? p);
  const t = palavras.join(' ');
  return t.charAt(0).toUpperCase() + t.slice(1);
}

// Valor de texto: códigos conhecidos viram nomes legíveis; cidades ficam com iniciais maiúsculas
export function textoLegivel(valor, nomeColuna = '') {
  if (valor === null || valor === undefined || valor === '') return SEM_VALOR;
  const s = String(valor);
  if (nomes.valores[s]) return nomes.valores[s];
  if (/cidade|city/i.test(nomeColuna)) return s.replace(/(^|\s)(\p{L})/gu, (m, a, b) => a + b.toUpperCase());
  return s;
}

// Identificadores da Olist: 32 caracteres hexadecimais (produtos, clientes, vendedores, pedidos)
export function ehCodigo(valor) {
  return typeof valor === 'string' && /^[0-9a-f]{32}$/.test(valor);
}

function colunaDeCodigos(campo, linhas) {
  const valores = linhas.map((l) => l[campo.nome]).filter((v) => v !== null && v !== undefined);
  return campo.tipo === 'texto' && valores.length > 0 && valores.every(ehCodigo);
}

export function codigoCurto(valor) {
  return String(valor).slice(0, 8) + '…';
}

function casasDecimais(valores) {
  return valores.every((v) => v === null || v === undefined || Number.isInteger(Number(v))) ? 0 : 2;
}

function formatador(campo, linhas) {
  if (campo.tipo === 'numero') {
    const tipo = tipoNumero(campo.nome);
    if (tipo === 'ano' || tipo === 'mes') return (v) => (v === null || v === undefined ? '' : String(Math.trunc(Number(v))));
    const casas = tipo === 'moeda' ? 2 : casasDecimais(linhas.map((l) => l[campo.nome]));
    const f = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: casas, maximumFractionDigits: casas });
    return (v) => {
      if (v === null || v === undefined) return '';
      const s = f.format(Number(v));
      if (tipo === 'moeda') return `R$ ${s}`;
      if (tipo === 'percentual') return `${s}%`;
      return s;
    };
  }
  if (campo.tipo === 'data') {
    // Coluna de data em que todos os valores são o dia 1 à meia-noite: mostra só mês/ano
    const mensal = linhas.length > 0 && linhas.every((l) => {
      const d = l[campo.nome] instanceof Date ? l[campo.nome] : new Date(l[campo.nome]);
      return !Number.isNaN(d.getTime()) && d.getUTCDate() === 1 && d.getUTCHours() === 0 && d.getUTCMinutes() === 0;
    });
    return (v) => {
      if (v === null || v === undefined) return '';
      const d = v instanceof Date ? v : new Date(v);
      if (Number.isNaN(d.getTime())) return String(v);
      return mensal ? d.toLocaleDateString('pt-BR', { month: '2-digit', year: 'numeric', timeZone: 'UTC' })
        : d.toLocaleDateString('pt-BR', { timeZone: 'UTC' });
    };
  }
  if (colunaDeCodigos(campo, linhas)) return (v) => (v === null || v === undefined ? SEM_VALOR : codigoCurto(v));
  return (v) => textoLegivel(v, campo.nome);
}

// A consulta não filtra nenhuma data: a resposta considera a base inteira
export function semPeriodo(sql) {
  const where = String(sql).match(/\bWHERE\b([\s\S]*)/i);
  return !where || !/(timestamp|_date)\b/i.test(where[1]);
}

export function gerarRelatorioHTML({ pergunta, sql, campos, linhas, geradoEm = new Date() }) {
  const vis = escolherVisualizacao(campos, linhas);
  const fmt = Object.fromEntries(campos.map((c) => [c.nome, formatador(c, linhas)]));
  const codigos = new Set(campos.filter((c) => colunaDeCodigos(c, linhas)).map((c) => c.nome));
  const titulo = (c) => rotuloLegivel(c.nome) + (codigos.has(c.nome) ? ' (código)' : '');
  const alinhaDireita = (c) => c.tipo === 'numero' && !ehPeriodo(c);

  let destaque = '';
  if (vis.tipo === 'indicador') {
    destaque = `<div class="indicadores">${campos.map((c) => `
      <div class="indicador"><span>${esc(rotuloLegivel(c.nome))}</span><strong>${esc(fmt[c.nome](linhas[0][c.nome]))}</strong></div>`).join('')}
    </div>`;
  } else if (vis.tipo === 'linha' || vis.tipo === 'barras') {
    destaque = '<div class="cartao grafico"><canvas id="grafico" aria-label="Gráfico do resultado"></canvas></div>';
  }

  const avisos = [];
  if (semPeriodo(sql)) avisos.push(`A pergunta não informou um período, então foram considerados todos os dados da base (${PERIODO_BASE}).`);
  if (codigos.size) avisos.push('A base da Olist não guarda o nome dos produtos, clientes e vendedores, só um código. Os códigos aparecem encurtados (o completo aparece ao passar o mouse e no CSV). Para produtos, experimente perguntar pela categoria.');
  const aviso = avisos.map((a) => `<p class="aviso">${esc(a)}</p>`).join('');

  const classe = (c) => (alinhaDireita(c) ? 'numero' : ehPeriodo(c) ? 'periodo' : c.tipo);
  const cabecalho = campos.map((c, i) => `<th data-col="${i}" data-tipo="${c.tipo}" class="${classe(c)}">${esc(titulo(c))}</th>`).join('');
  const celula = (c, l) => {
    const v = l[c.nome];
    const valor = c.tipo === 'numero' ? ` data-valor="${esc(v)}"` : '';
    const completo = codigos.has(c.nome) && v ? ` data-completo="${esc(v)}" title="${esc(v)}"` : '';
    return `<td class="${classe(c)}"${valor}${completo}>${esc(fmt[c.nome](v))}</td>`;
  };
  const corpo = linhas.map((l) => `<tr>${campos.map((c) => celula(c, l)).join('')}</tr>`).join('');

  let scriptGrafico = '';
  if (vis.tipo === 'linha' || vis.tipo === 'barras') {
    const rotulos = linhas.map((l) => fmt[vis.rotulo](l[vis.rotulo]));
    const valores = linhas.map((l) => Number(l[vis.valor]));
    const tipoValor = tipoNumero(vis.valor);
    scriptGrafico = `
${chartJsInline ? `<script>${chartJsInline.replace(/<\/script/gi, '<\\/script')}</script>` : '<script src="https://cdnjs.cloudflare.com/ajax/libs/Chart.js/4.4.1/chart.umd.min.js"></script>'}
<script>
(function () {
  var rotulos = ${JSON.stringify(rotulos)};
  var valores = ${JSON.stringify(valores)};
  var tipoValor = ${JSON.stringify(tipoValor)};
  var linha = ${JSON.stringify(vis.tipo === 'linha')};
  var horizontal = !linha && rotulos.some(function (r) { return r.length > 12; });
  var num = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 2 });
  function fmt(v) { var s = num.format(v); return tipoValor === 'moeda' ? 'R$ ' + s : tipoValor === 'percentual' ? s + '%' : s; }
  if (typeof Chart === 'undefined') { document.querySelector('.grafico').style.display = 'none'; return; }
  Chart.defaults.font.family = getComputedStyle(document.body).fontFamily;
  Chart.defaults.color = '#5b6670';
  var grade = { color: '#eef1f4' };
  var eixoValor = { beginAtZero: true, grid: grade, border: { display: false }, ticks: { callback: function (v) { return fmt(v); } }, title: { display: true, text: ${JSON.stringify(rotuloLegivel(vis.valor))} } };
  var eixoRotulo = { grid: { display: false }, ticks: { autoSkip: !horizontal } };
  new Chart(document.getElementById('grafico'), {
    type: ${JSON.stringify(vis.tipo === 'linha' ? 'line' : 'bar')},
    data: { labels: rotulos, datasets: [{ label: ${JSON.stringify(rotuloLegivel(vis.valor))}, data: valores,
      backgroundColor: linha ? 'rgba(31,95,191,.12)' : '#1f5fbf', borderColor: '#1f5fbf', borderWidth: linha ? 2 : 0,
      borderRadius: linha ? 0 : 4, maxBarThickness: 48, fill: linha, pointRadius: linha ? 3 : 0, tension: 0 }] },
    options: {
      locale: 'pt-BR', indexAxis: horizontal ? 'y' : 'x', responsive: true, maintainAspectRatio: false,
      plugins: { legend: { display: false }, tooltip: { callbacks: { label: function (c) { return fmt(c.parsed[horizontal ? 'x' : 'y']); } } } },
      scales: horizontal ? { x: eixoValor, y: eixoRotulo } : { x: eixoRotulo, y: eixoValor }
    }
  });
})();
</script>`;
  }

  return `<!doctype html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Relatório</title>
<style>
  :root { --texto: #1d2329; --suave: #5b6670; --borda: #e1e5ea; --fundo: #ffffff; --destaque: #1f5fbf; --claro: #f5f7f9; }
  * { box-sizing: border-box; }
  body { margin: 0; font-family: system-ui, -apple-system, "Segoe UI", Roboto, Arial, sans-serif; color: var(--texto); background: var(--fundo); }
  main { max-width: 980px; margin: 0 auto; padding: 24px 20px 32px; }
  h1 { font-size: 1.35rem; margin: 0 0 4px; line-height: 1.3; }
  .meta { color: var(--suave); font-size: .85rem; margin-bottom: 18px; }
  .aviso { background: #f1f5fc; border-left: 3px solid var(--destaque); border-radius: 0 6px 6px 0; padding: 9px 12px; font-size: .85rem; color: var(--suave); margin: 0 0 12px; }
  .indicadores { display: flex; flex-wrap: wrap; gap: 14px; margin: 6px 0 20px; }
  .indicador { border: 1px solid var(--borda); border-top: 3px solid var(--destaque); border-radius: 8px; padding: 16px 22px; min-width: 240px; }
  .indicador span { display: block; color: var(--suave); font-size: .85rem; margin-bottom: 6px; }
  .indicador strong { font-size: 2rem; font-variant-numeric: tabular-nums; }
  .cartao { border: 1px solid var(--borda); border-radius: 8px; padding: 14px; margin: 6px 0 18px; }
  .grafico { position: relative; height: 360px; }
  .barra { display: flex; gap: 8px; justify-content: space-between; align-items: center; margin: 8px 0; flex-wrap: wrap; }
  input[type=search] { padding: 7px 10px; border: 1px solid var(--borda); border-radius: 6px; min-width: 240px; font: inherit; font-size: .9rem; }
  button { padding: 7px 14px; border: 1px solid var(--borda); background: var(--claro); border-radius: 6px; cursor: pointer; font: inherit; font-size: .9rem; }
  button:hover { border-color: var(--destaque); }
  .tabela { overflow: auto; max-height: 520px; border: 1px solid var(--borda); border-radius: 8px; }
  table { border-collapse: collapse; width: 100%; font-size: .9rem; }
  th, td { padding: 8px 12px; border-bottom: 1px solid var(--borda); text-align: left; white-space: nowrap; }
  th { background: var(--claro); cursor: pointer; user-select: none; position: sticky; top: 0; font-weight: 600; }
  th::after { content: " ↕"; color: #aab3bc; font-weight: 400; }
  tbody tr:nth-child(even) { background: #fafbfc; }
  tbody tr:hover { background: #eef3fb; }
  tbody tr:last-child td { border-bottom: 0; }
  td.numero, th.numero { text-align: right; font-variant-numeric: tabular-nums; }
  td[title] { cursor: help; }
  details { margin-top: 18px; color: var(--suave); font-size: .85rem; }
  summary { cursor: pointer; }
  pre { background: var(--claro); padding: 10px; border-radius: 6px; overflow-x: auto; white-space: pre-wrap; }
  @media (max-width: 600px) { .grafico { height: 300px; } .indicador { min-width: 0; width: 100%; } input[type=search] { min-width: 0; flex: 1; } }
</style>
</head>
<body>
<main>
  <h1>${esc(pergunta)}</h1>
  <div class="meta">${linhas.length} linha(s) · gerado em ${esc(geradoEm.toLocaleString('pt-BR'))}</div>
  ${aviso}
  ${destaque}
  ${vis.tipo === 'indicador' ? '' : `<div class="barra">
    <input type="search" id="filtro" placeholder="Filtrar linhas..." aria-label="Filtrar linhas">
    <button id="csv" type="button">Baixar CSV</button>
  </div>
  <div class="tabela"><table id="tab"><thead><tr>${cabecalho}</tr></thead><tbody>${corpo}</tbody></table></div>`}
  <details><summary>Consulta usada</summary><pre>${esc(sql)}</pre></details>
</main>
${scriptGrafico}
<script>
(function () {
  // Quando o relatório está dentro da interface, avisa a altura para o quadro se ajustar
  function altura() {
    var fim = document.querySelector('main').getBoundingClientRect().bottom + window.scrollY;
    try { parent.postMessage({ alturaRelatorio: Math.ceil(fim) }, '*'); } catch (e) { /* aberto direto */ }
  }
  window.addEventListener('load', altura);
  document.addEventListener('toggle', altura, true);
  setTimeout(altura, 300);
  var tabela = document.getElementById('tab');
  if (!tabela) return;
  var corpo = tabela.tBodies[0];
  // Ordenar ao clicar no cabeçalho (números pelo valor original, guardado em data-valor)
  tabela.tHead.addEventListener('click', function (e) {
    var th = e.target.closest('th'); if (!th) return;
    var i = Number(th.dataset.col), num = th.dataset.tipo === 'numero';
    var asc = th.dataset.ordem !== 'asc'; th.dataset.ordem = asc ? 'asc' : 'desc';
    var linhas = Array.prototype.slice.call(corpo.rows);
    function valor(tr) { var c = tr.cells[i]; return num ? Number(c.dataset.valor) || 0 : c.textContent.toLowerCase(); }
    linhas.sort(function (a, b) { var x = valor(a), y = valor(b); return (x > y ? 1 : x < y ? -1 : 0) * (asc ? 1 : -1); });
    linhas.forEach(function (tr) { corpo.appendChild(tr); });
  });
  // Filtro de texto
  document.getElementById('filtro').addEventListener('input', function (e) {
    var q = e.target.value.toLowerCase();
    Array.prototype.forEach.call(corpo.rows, function (tr) { tr.style.display = tr.textContent.toLowerCase().indexOf(q) >= 0 ? '' : 'none'; });
  });
  // Exportar CSV (separado por ponto e vírgula, abre direto no Excel em português; códigos saem completos)
  document.getElementById('csv').addEventListener('click', function () {
    var linhas = [Array.prototype.map.call(tabela.tHead.rows[0].cells, function (c) { return c.textContent; })];
    Array.prototype.forEach.call(corpo.rows, function (tr) { if (tr.style.display !== 'none') linhas.push(Array.prototype.map.call(tr.cells, function (c) { return c.dataset.completo || c.textContent; })); });
    var csv = linhas.map(function (l) { return l.map(function (v) { return '"' + v.replace(/"/g, '""') + '"'; }).join(';'); }).join('\\n');
    var a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob(['\\ufeff' + csv], { type: 'text/csv;charset=utf-8' }));
    a.download = 'relatorio.csv'; a.click();
  });
})();
</script>
</body>
</html>`;
}
