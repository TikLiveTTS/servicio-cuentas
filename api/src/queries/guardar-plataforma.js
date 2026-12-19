'use strict';

const { query } = require('../db');

// Guarda la plataforma vinculada de un usuario (los tokens ya vienen
// cifrados, ver lib/cifrado.js — esta funcion no cifra nada, solo persiste).
// Una misma cuenta externa (canal) puede estar vinculada a varios usuarios
// nuestros (migracion 014). Volver a vincular la MISMA cuenta renueva tokens y
// scopes. Lanza con code 'ya_vinculado' si ESTE usuario tiene otra cuenta de esa
// plataforma (el llamador ya lo descarta; aca solo aparece por una carrera).
async function guardarPlataforma({
  userId,
  plataforma,
  plataformaUserId,
  plataformaUsername,
  accessTokenCifrado,
  refreshTokenCifrado,
  expiresAt,
  scopes,
}) {
  const { rows } = await query(
    `INSERT INTO plataformas_vinculadas
       (user_id, plataforma, plataforma_user_id, plataforma_username,
        access_token_cifrado, refresh_token_cifrado, expires_at, scopes)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
     ON CONFLICT (user_id, plataforma) DO UPDATE SET
       plataforma_username = EXCLUDED.plataforma_username,
       access_token_cifrado = EXCLUDED.access_token_cifrado,
       refresh_token_cifrado = EXCLUDED.refresh_token_cifrado,
       expires_at = EXCLUDED.expires_at,
       scopes = EXCLUDED.scopes
     WHERE plataformas_vinculadas.plataforma_user_id = EXCLUDED.plataforma_user_id
     RETURNING id`,
    [userId, plataforma, plataformaUserId, plataformaUsername,
      accessTokenCifrado, refreshTokenCifrado, expiresAt, scopes]
  );
  if (!rows[0]) {
    const e = new Error('el usuario ya tiene otra cuenta de esa plataforma vinculada');
    e.code = 'ya_vinculado';
    throw e;
  }
  return rows[0];
}

module.exports = { guardarPlataforma };
