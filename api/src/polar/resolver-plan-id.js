'use strict';

const { catalogoProductos } = require('./catalogo-productos');

// Mapea el product_id que manda Polar (webhook/reconciliacion) a nuestro
// plan_id local. Producto desconocido o ausente -> null: el caller NO debe
// conceder ningun plan (antes caia a 'pro' y un producto sin catalogar, p. ej.
// uno de Coins, habria regalado Pro).
function resolverPlanId(productId) {
  const producto = catalogoProductos().find((p) => p.id === productId);
  return producto ? producto.plan : null;
}

module.exports = { resolverPlanId };
