import type { Network } from "@x402/next";

// Default price in cents, can be overridden via X402_SHIRT_PRICE_CENTS env var
const DEFAULT_PRICE_CENTS = 2000; // $20.00

function getShirtPriceCents(): number {
  const envPrice = process.env.X402_SHIRT_PRICE_CENTS;
  if (envPrice) {
    const parsed = parseInt(envPrice, 10);
    if (!isNaN(parsed) && parsed >= 0) {
      return parsed;
    }
  }
  return DEFAULT_PRICE_CENTS;
}

export const BASE_PRICES_CENTS = {
  shirts: getShirtPriceCents(),
  "shirts/from-image": getShirtPriceCents(),
};

export type RouteKey = keyof typeof BASE_PRICES_CENTS;

export function getPrice(route: RouteKey): string {
  const cents = BASE_PRICES_CENTS[route];
  return (cents / 100).toFixed(2);
}

export const DEFAULT_NETWORK: Network = "eip155:8453"; // Base mainnet (CAIP-2 format)

export const PAY_TO_ADDRESS = "0xDDeAeb4639A7fC213264b57c8dc81a36229687dB";
