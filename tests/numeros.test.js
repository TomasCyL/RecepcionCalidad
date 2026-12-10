import { test } from 'node:test';
import assert from 'node:assert/strict';
import { leerNumero, formatoNumero } from '../src/domain/numeros.js';

test('coma y punto', () => { assert.equal(leerNumero('16,2'), 16.2); assert.equal(leerNumero('16.2'), 16.2); assert.equal(leerNumero(' 0,5 '), 0.5); });
test('vacío o texto es null', () => { assert.equal(leerNumero(''), null); assert.equal(leerNumero('abc'), null); assert.equal(leerNumero('-'), null); assert.equal(leerNumero(null), null); });
test('cero es cero, no vacío', () => assert.equal(leerNumero('0'), 0));
test('número ya numérico pasa igual', () => assert.equal(leerNumero(12.5), 12.5));
test('formato chileno', () => { assert.equal(formatoNumero(1234.5), '1.234,5'); assert.equal(formatoNumero(null), ''); assert.equal(formatoNumero(11.1, 2), '11,10'); });
