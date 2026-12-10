import { test } from 'node:test';
import assert from 'node:assert/strict';
import { puedeEditar, transicionar, tieneRol } from '../src/domain/estados.js';
import { regCereza } from './fixtures.js';

const registrador = { correo: 'calidad@cylfruit.com', roles: ['registrador'] };
const validador = { correo: 'jefa@cylfruit.com', roles: ['validador'] };
const admin = { correo: 'tomas@cylfruit.com', roles: ['administrador'] };
const en = estado => ({ ...regCereza(), estado });

test('enviar desde borrador', () => {
  const { registro, evento } = transicionar(en('BORRADOR'), 'ENVIAR', registrador);
  assert.equal(registro.estado, 'ENVIADA');
  assert.equal(evento.de, 'BORRADOR'); assert.equal(evento.a, 'ENVIADA'); assert.equal(evento.usuario, 'calidad@cylfruit.com');
  assert.equal(evento.idLocal, 'cer-1'); assert.ok(!Number.isNaN(Date.parse(evento.fechaHora)));
});
test('enviar desde devuelta', () => assert.equal(transicionar(en('DEVUELTA'), 'ENVIAR', registrador).registro.estado, 'ENVIADA'));
test('validar desde enviada', () => assert.equal(transicionar(en('ENVIADA'), 'VALIDAR', validador).registro.estado, 'VALIDADA'));
test('devolver desde enviada con comentario', () => {
  const { registro, evento } = transicionar(en('ENVIADA'), 'DEVOLVER', validador, 'Revisar calibres');
  assert.equal(registro.estado, 'DEVUELTA'); assert.equal(evento.comentario, 'Revisar calibres');
});
test('devolver sin comentario falla', () => {
  assert.throws(() => transicionar(en('ENVIADA'), 'DEVOLVER', validador, '  '), /comentario/i);
});
test('validar desde borrador falla', () => assert.throws(() => transicionar(en('BORRADOR'), 'VALIDAR', validador)));
test('registrador no puede validar', () => assert.throws(() => transicionar(en('ENVIADA'), 'VALIDAR', registrador), /permiso/i));
test('validador no puede enviar', () => assert.throws(() => transicionar(en('BORRADOR'), 'ENVIAR', validador), /permiso/i));
test('administrador puede todo', () => {
  assert.equal(transicionar(en('BORRADOR'), 'ENVIAR', admin).registro.estado, 'ENVIADA');
  assert.equal(transicionar(en('ENVIADA'), 'VALIDAR', admin).registro.estado, 'VALIDADA');
  assert.ok(tieneRol(admin, 'validador'));
});
test('validada no admite acciones', () => {
  for (const a of ['ENVIAR', 'DEVOLVER', 'VALIDAR']) assert.throws(() => transicionar(en('VALIDADA'), a, admin, 'x'));
});
test('editable solo en borrador y devuelta', () => {
  assert.ok(puedeEditar(en('BORRADOR'), registrador)); assert.ok(puedeEditar(en('DEVUELTA'), registrador));
  assert.ok(!puedeEditar(en('ENVIADA'), registrador)); assert.ok(!puedeEditar(en('VALIDADA'), admin));
  assert.ok(!puedeEditar(en('BORRADOR'), validador));
});
test('transicionar no modifica el registro original', () => {
  const r = en('BORRADOR'); transicionar(r, 'ENVIAR', registrador); assert.equal(r.estado, 'BORRADOR');
});
