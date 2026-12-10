// Cálculo da pontuação SUS (BROOKE, 1996).
// Itens ímpares: resposta - 1. Itens pares: 5 - resposta. Soma x 2,5 (0 a 100).
export function calcularSUS(respostas) {
  if (respostas.length !== 10) throw new Error('O SUS tem 10 itens');
  let soma = 0;
  respostas.forEach((r, i) => {
    const v = Number(r);
    if (!Number.isInteger(v) || v < 1 || v > 5) throw new Error(`Resposta inválida no item ${i + 1}: ${r}`);
    soma += (i % 2 === 0) ? v - 1 : 5 - v;
  });
  return soma * 2.5;
}
