import test from 'node:test';
import assert from 'node:assert/strict';
import { access } from './access.mjs';

const password = 'password-only-for-local-tests';
const base = 'https://visor.example';
const request = (path, options) => new Request(base+path,options);
const submit = (secret, path, origin = base) => request('/_acceso',{
  method:'POST', headers:{origin},
  body:new URLSearchParams({password:secret,continuar:path}),
});

test('keeps all asset types private and presents login for direct module links',async () => {
  const home = await access(request('/?pagina=104'),password);
  assert.equal(home.status,200);
  assert.match(await home.text(),/value="\/\?pagina=104"/);
  for (const path of ['/assets/modelos/persona.glb','/assets/objetivos/ilustraciones.mind','/visor.js','/visor.webmanifest','/codo/assets/pagina-78-impresion.pdf']) {
    const denied=await access(request(path),password);
    assert.equal(denied.status,401);
    assert.match(denied.headers.get('cache-control'),/no-store/);
  }
  assert.equal((await access(request('/assets/modelos/persona.glb'),'' )).status,503);
});

test('issues and validates a signed session while rejecting invalid requests',async () => {
  assert.equal((await access(submit('incorrect','/'),password)).status,401);
  assert.equal((await access(submit(password,'/','https://other.example'),password)).status,403);
  const reply=await access(submit(password,'/?pagina=104'),password);
  assert.equal(reply.status,303);
  assert.equal(reply.headers.get('location'),'/?pagina=104');
  const signed=reply.headers.get('set-cookie');
  assert.match(signed,/HttpOnly/);
  assert.match(signed,/Secure/);
  const cookie=signed.split(';')[0];
  assert.equal(await access(request('/assets/modelos/persona.glb',{headers:{cookie}}),password),null);
  const replacement = cookie.slice(-1)==='x'?'y':'x';
  assert.equal((await access(request('/assets/modelos/persona.glb',{headers:{cookie:cookie.slice(0,-1)+replacement}}),password)).status,401);
  const next=await access(submit(password,'//other.example'),password);
  assert.equal(next.headers.get('location'),'/');
  const out=await access(request('/_salir',{method:'POST',headers:{origin:base,cookie}}),password);
  assert.match(out.headers.get('set-cookie'),/Max-Age=0/);
});
