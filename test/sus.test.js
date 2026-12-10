// Testes do cálculo da pontuação SUS
import test from 'node:test';
import assert from 'node:assert/strict';
import { calcularSUS } from '../avaliacao/sus.js';

test('todas as respostas positivas no máximo dão 100', () => {
  assert.equal(calcularSUS([5, 1, 5, 1, 5, 1, 5, 1, 5, 1]), 100);
});
test('todas as respostas no pior caso dão 0', () => {
  assert.equal(calcularSUS([1, 5, 1, 5, 1, 5, 1, 5, 1, 5]), 0);
});
test('todas as respostas neutras dão 50', () => {
  assert.equal(calcularSUS([3, 3, 3, 3, 3, 3, 3, 3, 3, 3]), 50);
});
test('exemplo misto', () => {
  // ímpares: 4,4,5,4,4 -> 3+3+4+3+3 = 16; pares: 2,1,2,1,2 -> 3+4+3+4+3 = 17; (16+17)*2,5 = 82,5
  assert.equal(calcularSUS([4, 2, 4, 1, 5, 2, 4, 1, 4, 2]), 82.5);
});
test('resposta fora da escala é recusada', () => {
  assert.throws(() => calcularSUS([6, 1, 5, 1, 5, 1, 5, 1, 5, 1]));
});
