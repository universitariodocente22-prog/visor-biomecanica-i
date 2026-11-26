import { execFileSync } from 'node:child_process';
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const temp = mkdtempSync(join(tmpdir(),'visor-build-'));
try {
  execFileSync('unzip',['-q','Visor_RA_Biomecanica_I_Completo.zip','-d',temp]);
  const viewer = join(temp,'visor-ra-completo');
  cpSync('refinamientos',viewer,{recursive:true});
  execFileSync('patch',['-d',viewer,'-p0'],{input:readFileSync('refinamientos-visor.patch')});
  rmSync('dist',{recursive:true,force:true});
  cpSync(viewer,'dist',{recursive:true});
  for (const file of ['abrir_visor.py','LEEME.md']) rmSync(join('dist',file));
  for (const file of ['visor.webmanifest','visor-icon.svg']) cpSync(join('deploy-vercel',file),join('dist',file));
  const home = 'dist/index.html';
  const html = readFileSync(home,'utf8');
  const metadata = '<meta name="theme-color" content="#0c2232"><link rel="manifest" href="/visor.webmanifest" crossorigin="use-credentials"><link rel="icon" href="/visor-icon.svg" type="image/svg+xml"><link rel="apple-touch-icon" href="/visor-icon.svg">';
  const session = '<form method="post" action="/_salir" style="display:flex;justify-content:flex-end;padding:.5rem 1rem"><button class="secondary" type="submit">Cerrar sesión</button></form>';
  if (!html.includes('</head>') || !html.includes('</body>')) throw new Error('Plantilla del visor incompleta');
  writeFileSync(home,html.replace('</head>',metadata+'</head>').replace('</body>',session+'</body>'));
} finally {
  rmSync(temp,{recursive:true,force:true});
}
