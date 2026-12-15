'use strict';

/**
 * Variante de meme que le toca a este usuario: siempre entre las que MENOS le han salido (bolas ya otorgadas, abiertas o
 * no), asi ve los 5 antes de repetir uno. Corre dentro de la transaccion del giro, que ya serializa al usuario.
 * `azar(max)` devuelve un entero en [1, max].
 */
async function elegirMeme(client, { userId, seasonId, variantes, azar }) {
  const { rows } = await client.query(
    `SELECT variante, count(*)::int AS n FROM season_mystery_balls
      WHERE user_id = $1 AND season_id = $2 AND categoria = 'meme' GROUP BY variante`,
    [userId, seasonId]
  );
  const vistos = new Map(rows.map((r) => [r.variante, r.n]));
  const cuenta = (v) => vistos.get(v) ?? 0;
  const todas = Array.from({ length: variantes }, (_, i) => i + 1);
  const minimo = Math.min(...todas.map(cuenta));
  const candidatas = todas.filter((v) => cuenta(v) === minimo);
  return candidatas[azar(candidatas.length) - 1];
}

module.exports = { elegirMeme };
