import { createHash, createHmac, timingSafeEqual } from 'node:crypto';

const cookie = '__Host-visori';
const sessionAge = 8 * 60 * 60;
const cookieAttributes = 'Path=/; Secure; HttpOnly; SameSite=Lax';
const responseHeaders = {'Cache-Control':'private, no-store','X-Robots-Tag':'noindex, nofollow',
  'X-Content-Type-Options':'nosniff','Referrer-Policy':'same-origin'};

const mac = (value, key) => createHmac('sha256', key).update('visor-biomecanica:v1:' + value).digest('base64url');
const hash = value => createHash('sha256').update(value).digest();

function authenticated(request, password) {
  const value = (request.headers.get('cookie') ?? '').split(';').map(part => part.trim())
    .find(part => part.startsWith(cookie + '='))?.slice(cookie.length + 1);
  if (!value || !/^\d{10}\.[A-Za-z0-9_-]{43}$/.test(value)) return false;
  const [expiry, signature] = value.split('.');
  const now = Math.floor(Date.now() / 1000);
  const seconds = Number(expiry);
  return seconds > now && seconds <= now + sessionAge &&
    timingSafeEqual(Buffer.from(signature), Buffer.from(mac(expiry, password)));
}

function continuation(value) {
  if (typeof value !== 'string') return '/';
  if (/^\/(?:index\.html)?\?pagina=[1-9][0-9]{0,2}$/.test(value)) return value;
  if (value === '/codo/' || value === '/codo/index.html') return '/codo/';
  return '/';
}

function shell(nextPath, rejected = false) {
  return `<!doctype html><html lang="es"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="theme-color" content="#0c2232"><title>Acceder · Visor de Biomecánica I</title>
<style>
:root{color-scheme:dark;font:16px/1.5 system-ui,sans-serif;background:#0c2232;color:#edf7fa}
*{box-sizing:border-box}body{margin:0;min-height:100svh;display:grid;place-items:center;padding:24px;background:radial-gradient(ellipse at 25% 0%,#184452,#0c2232 72%)}
main{width:min(100%,420px);padding:32px;border:1px solid #456674;border-radius:22px;background:#102938}
.marca{color:#9dd6d2;font-size:.84rem;font-weight:700;margin:0 0 7px}h1{font-size:clamp(1.6rem,7vw,2.25rem);line-height:1.08;margin:0 0 12px;letter-spacing:-.035em}
p{color:#c5d9df;margin:0 0 24px}label{display:block;font-weight:650;margin:0 0 7px}
input,button{width:100%;font:inherit;border-radius:10px;padding:11px 12px}
input{background:#0d2230;color:#fff;border:1px solid #64828d}button{margin-top:14px;background:#95dcd3;color:#08232a;font-weight:750;border:0;cursor:pointer}
:focus-visible{outline:3px solid #abdeda;outline-offset:3px}.error{color:#ffc7b9;margin-top:12px}
</style></head><body><main><p class="marca">Biomecánica I · UNO Tarija</p>
<h1>Visor de realidad aumentada</h1><p>Introduce la contraseña que te dio el docente.</p>
<form method="post" action="/_acceso">
<input type="hidden" name="continuar" value="${nextPath}">
<label for="password">Contraseña del curso</label>
<input type="password" name="password" id="password" autocomplete="current-password" maxlength="128" required${rejected ? ' aria-describedby="aviso" aria-invalid="true"' : ''}>
${rejected ? '<p class="error" id="aviso" role="alert">La contraseña no es correcta.</p>' : ''}
<button type="submit">Abrir el visor</button></form></main></body></html>`;
}

function page(body, status = 200) {
  return new Response(body,{status,headers:{...responseHeaders,'Content-Type':'text/html; charset=utf-8',
    'Content-Security-Policy':"default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'"}});
}

function redirect(path, item) {
  return new Response(null,{status:303,headers:{...responseHeaders,Location:path,'Set-Cookie':item}});
}

export async function access(request, password) {
  if (typeof password !== 'string' || password.length < 12 || password.length > 128) {
    return page('<!doctype html><title>Visor de Biomecánica I</title><h1>Acceso pendiente de activar</h1>',503);
  }
  const url = new URL(request.url);
  const route = url.pathname;
  if ((route === '/_acceso' || route === '/_salir') && request.method === 'POST') {
    if (request.headers.get('origin') !== url.origin) return page('Origen de solicitud inválido.',403);
    if (route === '/_salir') return redirect('/',cookie+'=; Max-Age=0; '+cookieAttributes);
    if (!(request.headers.get('content-type') ?? '').startsWith('application/x-www-form-urlencoded')) {
      return page('Formato de solicitud inválido.',415);
    }
    const reader = request.body?.getReader();
    if (!reader) return page('Formulario vacío.',400);
    const decoder = new TextDecoder();
    let size = 0;
    let body = '';
    for (;;) {
      const {value, done} = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > 2048) {
        await reader.cancel();
        return page('Formulario demasiado grande.',413);
      }
      body += decoder.decode(value,{stream:true});
    }
    const form = new URLSearchParams(body + decoder.decode());
    const nextPath = continuation(form.get('continuar'));
    const submitted = form.get('password') ?? '';
    if (submitted.length > 128 || !timingSafeEqual(hash(submitted),hash(password))) {
      return page(shell(nextPath,true),401);
    }
    const expiry = String(Math.floor(Date.now() / 1000) + sessionAge);
    return redirect(nextPath,`${cookie}=${expiry}.${mac(expiry,password)}; Max-Age=${sessionAge}; ${cookieAttributes}`);
  }
  if (route === '/_acceso' || route === '/_salir') return page('Método no permitido.',405);
  if (authenticated(request,password)) return null;
  if ((request.method === 'GET' || request.method === 'HEAD') &&
      (route === '/' || route === '/index.html' || route === '/codo/' || route === '/codo/index.html')) {
    return page(request.method === 'HEAD' ? null : shell(continuation(route+url.search)));
  }
  return new Response(null,{status:401,headers:responseHeaders});
}
