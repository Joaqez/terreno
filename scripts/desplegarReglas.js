/**
 * Publica firestore.rules y storage.rules con la API de Firebase Rules.
 *
 * Se usa en vez de `firebase deploy --only firestore:rules,storage` porque
 * firebase-tools primero consulta si la API de Storage está habilitada, y la
 * cuenta de servicio no tiene ese permiso (403 en serviceusage). Publicar
 * reglas sí puede: crea una versión (ruleset) y apunta la publicación a ella.
 *
 * Uso: npm run deploy:reglas   (corre antes las pruebas)
 *      node scripts/desplegarReglas.js --revertir <rulesetFirestore> <rulesetStorage>
 *        vuelve a apuntar a versiones anteriores (ids en docs/plan-perfil-externo.md).
 */
const fs = require('fs');
const path = require('path');
const { cuentaServicio, tokenGoogle } = require('./googleToken');

const PROYECTO = cuentaServicio.project_id;
const BUCKET = process.env.EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET;
const API = `https://firebaserules.googleapis.com/v1/projects/${PROYECTO}`;
const PUBLICACIONES = {
  'firestore.rules': 'cloud.firestore',
  'storage.rules': `firebase.storage/${BUCKET}`,
};

async function llamar(token, metodo, url, cuerpo) {
  const r = await fetch(url, {
    method: metodo,
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: cuerpo ? JSON.stringify(cuerpo) : undefined,
  });
  const j = await r.json();
  if (!r.ok) throw new Error(`${metodo} ${url}: HTTP ${r.status} ${JSON.stringify(j.error ?? j)}`);
  return j;
}

async function apuntar(token, archivo, rulesetName) {
  const release = `projects/${PROYECTO}/releases/${PUBLICACIONES[archivo]}`;
  await llamar(token, 'PATCH', `https://firebaserules.googleapis.com/v1/${release}`, {
    release: { name: release, rulesetName },
  });
  console.log(`  ${archivo} → ${rulesetName.split('/').pop()}`);
}

(async () => {
  if (!BUCKET) throw new Error('Falta EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET en .env');
  const token = await tokenGoogle();
  const antes = await llamar(token, 'GET', `${API}/releases`);
  console.log('Publicado antes:');
  for (const r of antes.releases ?? []) console.log(`  ${r.name.split('/releases/')[1]} → ${r.rulesetName.split('/').pop()}`);

  const i = process.argv.indexOf('--revertir');
  if (i >= 0) {
    const [fs_, st] = process.argv.slice(i + 1);
    if (!fs_ || !st) throw new Error('Uso: --revertir <rulesetFirestore> <rulesetStorage>');
    console.log('Revirtiendo:');
    await apuntar(token, 'firestore.rules', `projects/${PROYECTO}/rulesets/${fs_}`);
    await apuntar(token, 'storage.rules', `projects/${PROYECTO}/rulesets/${st}`);
    return;
  }

  console.log('Publicando:');
  for (const archivo of Object.keys(PUBLICACIONES)) {
    const contenido = fs.readFileSync(path.join(__dirname, '..', archivo), 'utf8');
    const ruleset = await llamar(token, 'POST', `${API}/rulesets`, { source: { files: [{ name: archivo, content: contenido }] } });
    await apuntar(token, archivo, ruleset.name);
  }
})().catch((e) => {
  console.error(e.message);
  process.exit(1);
});
