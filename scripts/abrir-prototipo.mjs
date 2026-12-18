// Foreground preview of the actual portable HTML. No server or browser profile needed.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync, watch } from 'node:fs';
import { basename, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const file = fileURLToPath(new URL('../dist/Simulador-RC-Plus.html', import.meta.url));
const live = process.argv.includes('--seguir');
let lastOpened;

function openInBrowser() {
  const isWsl = process.platform === 'linux' && process.env.WSL_DISTRO_NAME;
  if (isWsl || process.platform === 'win32') {
    const path = isWsl ? execFileSync('wslpath', ['-w', file], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] }).trimEnd() : file;
    const literal = path.replaceAll("'", "''");
    execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command',
      `Start-Process -FilePath '${literal}' -ErrorAction Stop`], { stdio: 'inherit' });
  } else {
    execFileSync(process.platform === 'darwin' ? 'open' : 'xdg-open', [file], { stdio: 'inherit' });
  }
}

function show(initial) {
  try {
    const html = readFileSync(file);
    // Vite empties dist before rebuilding. Only the finished portable includes the licence footer.
    if (!html.subarray(-32).toString().trimEnd().endsWith('-->')) {
      if (initial && !live) throw new Error('El archivo todavía no está completo.');
      return;
    }
    const version = createHash('sha256').update(html).digest('hex');
    if (version === lastOpened) return;
    openInBrowser();
    lastOpened = version;
    console.log('Apertura solicitada al navegador · ' + version.slice(0, 8));
  } catch (error) {
    if (error.code === 'ENOENT' && error.path === file) {
      if (!initial && live) return;
      console.error('Falta el HTML portátil. Ejecuta npm run build primero.');
    } else {
      console.error('No se pudo abrir el prototipo.', error.message);
      console.error('Ábrelo desde tu escritorio en', file);
    }
    process.exitCode = 1;
  }
}

show(true);
if (live && !process.exitCode) {
  console.log('Vista previa activa. Cada versión distinta se abre en el navegador. Ctrl+C para salir.');
  let pending;
  watch(dirname(file), (_event, name) => {
    if (name && name !== basename(file)) return;
    clearTimeout(pending);
    pending = setTimeout(() => show(false), 250);
  });
}
