import { CreateShirtBody, ShirtJob } from "@/lib/contracts/shirt";
import { executeCreateShirtWorkflow } from "@/lib/tasks/create-shirt-workflow";
import { createX402Route } from "@/lib/x402/route-builder";
import { getPrice, DEFAULT_NETWORK } from "@/lib/x402/pricing";
import { randomUUID } from "crypto";

// Business validators that go beyond Zod
function validateAddressBusinessRules(addr: { country: string; zip: string }) {
  // Add country-specific ZIP heuristics as needed; keep minimal for now.
  if (addr.country === "US" && !/^\d{5}(-\d{4})?$/.test(addr.zip)) {
    return {
      ok: false as const,
      code: "INVALID_ADDRESS",
      message: "Invalid US ZIP format",
    };
  }
  return { ok: true as const };
}

export const POST = createX402Route()
  .price(getPrice("shirts"), DEFAULT_NETWORK)
  .body(CreateShirtBody)
  .output(ShirtJob)
  .description("AI-generated shirt design + purchase")
  .handler(async ({ body }) => {
    // Business validation
    const biz = validateAddressBusinessRules({
      country: body.address_to.country,
      zip: body.address_to.zip,
    });
    if (!biz.ok) {
      return { success: false, error: biz.message };
    }

    const jobId = randomUUID();

    // Execute the complete workflow synchronously
    // (image generation + product creation + order submission)
    const result = await executeCreateShirtWorkflow(body, jobId, {
      variantId: undefined, // Will be determined by size/color
    });

    // If workflow failed, return failure - x402 middleware won't settle payment
    if (!result.success) {
      return { success: false, error: result.error || "Workflow failed" };
    }

    // Success - return data, x402 middleware will settle payment
    return {
      id: jobId,
      status: "completed" as const,
      productId: result.productId,
      orderId: result.orderId,
      trackingInfo: result.trackingInfo,
    };
  });
