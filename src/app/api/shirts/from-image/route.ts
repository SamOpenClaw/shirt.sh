import { AddressTo, ShirtJob } from "@/lib/contracts/shirt";
import {
  createDirectPrintifyOrder,
  validateAddressWithPrintify,
} from "@/lib/services/printify-order";
import { createX402Route } from "@/lib/x402/route-builder";
import { getPrice, DEFAULT_NETWORK } from "@/lib/x402/pricing";
import { randomUUID } from "crypto";
import { z } from "zod";

// Schema for image-based shirt creation
export const CreateShirtFromImageBody = z.object({
  imageUrl: z
    .string()
    .min(1, "Image URL is required")
    .describe("HTTP/HTTPS URL or base64 data URL (data:image/...)"),
  size: z.enum(["S", "M", "L", "XL", "2XL", "3XL", "4XL", "5XL"]).default("XL"),
  color: z.enum(["Black", "White"]).default("White"),
  address_to: AddressTo,
});

// Business validation
function validateAddressBusinessRules(addr: { country: string; zip: string }) {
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
  .price(getPrice("shirts/from-image"), DEFAULT_NETWORK)
  .body(CreateShirtFromImageBody)
  .output(ShirtJob)
  .description("Custom shirt from your image")
  .handler(async ({ body }) => {
    // Business validation (local checks)
    const biz = validateAddressBusinessRules({
      country: body.address_to.country,
      zip: body.address_to.zip,
    });
    if (!biz.ok) {
      return { success: false, error: biz.message };
    }

    // Validate address with Printify before creating order
    const addressValidation = await validateAddressWithPrintify(body.address_to);
    if (!addressValidation.valid) {
      return {
        success: false,
        error: `Invalid shipping address: ${addressValidation.error}`,
      };
    }

    const jobId = randomUUID();

    // Create product and order with provided image (skip AI generation)
    const order = await createDirectPrintifyOrder({
      imageUrl: body.imageUrl,
      size: body.size,
      color: body.color,
      quantity: 1,
      addressTo: body.address_to,
    });

    // Success - return data, x402 middleware will settle payment
    return {
      id: jobId,
      status: "completed" as const,
      orderId: order.id,
      productId: order.productId,
    };
  });
