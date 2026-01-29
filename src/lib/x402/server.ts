import { x402ResourceServer, HTTPFacilitatorClient } from "@x402/core/server";
import { registerExactEvmScheme } from "@x402/evm/exact/server";
import { facilitator as x402Facilitator } from "@coinbase/x402";

const facilitator = new HTTPFacilitatorClient(x402Facilitator);
export const x402Server = new x402ResourceServer(facilitator);
registerExactEvmScheme(x402Server);

// Settlement hooks for logging/monitoring
// eslint-disable-next-line @typescript-eslint/no-explicit-any
x402Server.onAfterSettle(async (ctx: any) => {
  console.log("[x402] Payment settled", {
    tx: ctx.result.transaction,
    network: ctx.result.network,
    payer: ctx.result.payer,
    amount: ctx.requirements.amount,
  });
});

// eslint-disable-next-line @typescript-eslint/no-explicit-any
x402Server.onSettleFailure(async (ctx: any) => {
  console.error("[x402] Settlement failed - needs manual review", {
    error: ctx.error.message,
  });
});
