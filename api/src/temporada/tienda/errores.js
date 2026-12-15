'use strict';

class ProductoNoEncontradoError extends Error {
  constructor(productId) {
    super(`Producto ${productId} no disponible`);
    this.code = 'producto_no_encontrado';
  }
}

class ProductoYaPoseidoError extends Error {
  constructor(productId) {
    super(`Ya tienes ${productId}`);
    this.code = 'producto_ya_poseido';
  }
}

module.exports = { ProductoNoEncontradoError, ProductoYaPoseidoError };
