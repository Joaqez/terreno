/**
 * Token de acceso a las APIs de Google con la cuenta de servicio de
 * GOOGLE_APPLICATION_CREDENTIALS (.env). Sin dependencias: firma el JWT con
 * `crypto`. Lo usan probarReglas.js y desplegarReglas.js.
 */
require('dotenv').config();
const crypto = require('crypto');
const fs = require('fs');

const cuentaServicio = JSON.parse(fs.readFileSync(process.env.GOOGLE_APPLICATION_CREDENTIALS, 'utf8'));

async function tokenGoogle() {
  const sa = cuentaServicio;
  const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
  const ahora = Math.floor(Date.now() / 1000);
  const cuerpo = `${b64({ alg: 'RS256', typ: 'JWT' })}.${b64({
    iss: sa.client_email,
    scope: 'https://www.googleapis.com/auth/cloud-platform',
    aud: 'https://oauth2.googleapis.com/token',
    iat: ahora,
    exp: ahora + 600,
  })}`;
  const firma = crypto.createSign('RSA-SHA256').update(cuerpo).sign(sa.private_key, 'base64url');
  const r = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: `grant_type=urn:ietf:params:oauth:grant-type:jwt-bearer&assertion=${cuerpo}.${firma}`,
  });
  const j = await r.json();
  if (!j.access_token) throw new Error('No se pudo obtener token: ' + JSON.stringify(j));
  return j.access_token;
}

module.exports = { cuentaServicio, tokenGoogle };
