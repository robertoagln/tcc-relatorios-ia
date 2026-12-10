// Comparação de resultados para a acurácia de execução (Execution Accuracy).
// Duas consultas são consideradas equivalentes quando retornam o mesmo conjunto de linhas,
// sem importar a ordem das linhas, a ordem das colunas ou o nome das colunas.
// Números são comparados com duas casas decimais e, se não baterem, com uma casa, para não penalizar
// ROUND a mais ou a menos. (Versão anterior comparava só com uma casa: um valor que o gabarito
// arredondava com ROUND(x, 2) e o modelo não arredondava podia cair em lados diferentes, como
// 123,449 -> 123,45 -> 123,5 contra 123,449 -> 123,4, e uma resposta certa era marcada como errada.)

let casas = 2;
function arred(n) { const f = 10 ** casas; return (Math.round(n * f + 1e-9) / f).toFixed(casas); }

function normalizarValor(v) {
  if (v === null || v === undefined) return 'null';
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  if (typeof v === 'number') return arred(v);
  const s = String(v).trim();
  if (/^-?\d+(\.\d+)?$/.test(s)) return arred(Number(s));
  if (/^\d{4}-\d{2}$/.test(s)) return `${s}-01`;
  if (/^\d{4}-\d{2}-\d{2}([ T].*)?$/.test(s)) return s.slice(0, 10);
  return s.toLowerCase();
}

function chaveLinha(valores) {
  return valores.map(normalizarValor).join('|');
}

function contar(linhas) {
  const m = new Map();
  for (const l of linhas) { const k = chaveLinha(l); m.set(k, (m.get(k) ?? 0) + 1); }
  return m;
}

function mapasIguais(a, b) {
  if (a.size !== b.size) return false;
  for (const [k, v] of a) if (b.get(k) !== v) return false;
  return true;
}

function permutacoes(n) {
  if (n === 1) return [[0]];
  const r = [];
  for (const p of permutacoes(n - 1)) for (let i = 0; i <= p.length; i++) r.push([...p.slice(0, i), n - 1, ...p.slice(i)]);
  return r;
}

// linhas: array de objetos; campos: array de nomes de coluna
export function resultadosEquivalentes(refLinhas, refCampos, genLinhas, genCampos) {
  for (const c of [2, 1]) {
    casas = c;
    if (compararComPrecisao(refLinhas, refCampos, genLinhas, genCampos)) return true;
  }
  return false;
}

function compararComPrecisao(refLinhas, refCampos, genLinhas, genCampos) {
  if (refLinhas.length !== genLinhas.length) return false;
  if (refCampos.length !== genCampos.length) return false;
  const ref = contar(refLinhas.map((l) => refCampos.map((c) => l[c])));
  const n = genCampos.length;
  const opcoes = n <= 6 ? permutacoes(n) : [Array.from({ length: n }, (_, i) => i)];
  for (const ordem of opcoes) {
    const gen = contar(genLinhas.map((l) => ordem.map((i) => l[genCampos[i]])));
    if (mapasIguais(ref, gen)) return true;
  }
  return false;
}
