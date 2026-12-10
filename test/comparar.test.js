// Testes da comparação de resultados usada na acurácia de execução
import test from 'node:test';
import assert from 'node:assert/strict';
import { resultadosEquivalentes } from '../avaliacao/comparar.js';

const ref = [{ estado: 'SP', total: 10.456 }, { estado: 'RJ', total: 5 }];

test('mesma resposta com linhas em outra ordem é considerada correta', () => {
  assert.ok(resultadosEquivalentes(ref, ['estado', 'total'], [{ e: 'RJ', t: 5 }, { e: 'SP', t: 10.456 }], ['e', 't']));
});
test('colunas em outra ordem e com outro nome são consideradas corretas', () => {
  assert.ok(resultadosEquivalentes(ref, ['estado', 'total'], [{ t: 10.456, e: 'SP' }, { t: 5, e: 'RJ' }], ['t', 'e']));
});
test('arredondamento diferente (ROUND 2 casas) não muda o resultado', () => {
  assert.ok(resultadosEquivalentes(ref, ['estado', 'total'], [{ e: 'SP', t: 10.46 }, { e: 'RJ', t: 5.0 }], ['e', 't']));
});
test('mês como data ou como texto AAAA-MM é equivalente', () => {
  const r = [{ mes: new Date('2017-01-01T00:00:00Z'), n: 800 }];
  assert.ok(resultadosEquivalentes(r, ['mes', 'n'], [{ m: '2017-01', n: 800 }], ['m', 'n']));
});
test('valor diferente é considerado incorreto', () => {
  assert.equal(resultadosEquivalentes(ref, ['estado', 'total'], [{ e: 'SP', t: 11 }, { e: 'RJ', t: 5 }], ['e', 't']), false);
});
test('coluna a mais é considerada incorreta', () => {
  assert.equal(resultadosEquivalentes(ref, ['estado', 'total'], [{ e: 'SP', t: 10.456, x: 1 }, { e: 'RJ', t: 5, x: 2 }], ['e', 't', 'x']), false);
});
test('quantidade de linhas diferente é considerada incorreta', () => {
  assert.equal(resultadosEquivalentes(ref, ['estado', 'total'], [{ e: 'SP', t: 10.456 }], ['e', 't']), false);
});
test('ROUND(x, 2) no gabarito e valor sem arredondar no modelo são equivalentes', () => {
  const r = [{ estado: 'SP', ticket: 123.45 }];
  assert.ok(resultadosEquivalentes(r, ['estado', 'ticket'], [{ e: 'SP', t: 123.449 }], ['e', 't']));
});
