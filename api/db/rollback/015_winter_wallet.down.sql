-- Revierte 015_winter_wallet.sql. Orden inverso por las FK (movements/wallets
-- referencian seasons). Ninguna de las 3 tablas es referenciada por nada mas.

DROP TABLE IF EXISTS wallet_movements;
DROP TABLE IF EXISTS wallets;
DROP TABLE IF EXISTS seasons;
