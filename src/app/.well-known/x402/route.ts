import { BASE_PRICES_CENTS, getPrice } from "@/lib/x402/pricing";
import { NextResponse } from "next/server";

const BASE_URL = process.env.NEXT_PUBLIC_BASE_URL || "https://shirtslop.com";

// LLM instructions for the API
const LLMS_TXT = `
# ShirtSlop API

Create custom t-shirts with AI-generated designs or your own images.

## Endpoints

### POST /api/shirts
Create a shirt from an AI prompt. Requires:
- prompt: Design description (10-4000 chars)
- size: S, M, L, XL, 2XL, 3XL, 4XL, 5XL
- color: Black or White
- address_to: Shipping address object with first_name, last_name, email, country (ISO-3166-1 alpha-2), address1, city, zip

### POST /api/shirts/from-image
Create a shirt from your own image. Requires:
- imageUrl: HTTP URL or base64 data URL
- size, color, address_to: Same as above

Price: $${getPrice("shirts")} per shirt (includes design + printing + shipping)
`;

/**
 * X402 Discovery Endpoint
 * Returns a document listing all x402 resources available in this API.
 * Spec: https://x402.dev/protocol
 */
export async function GET() {
  const resources = Object.keys(BASE_PRICES_CENTS).map((route) => `/api/${route}`);

  return NextResponse.json(
    {
      version: 1,
      resources,
      ownershipProofs: [
        "0x1e5f317830136c396d126d2d5027bef113aa4b2e6e1ef793a6ad36b7c6d8b5131c0537145d3ddaf3e45255868822646637ef37d950bd242d611c7a5a83a3e0991c", // https://shirt.sh
        "0x082da58c062805a9b4df24b52f0870a5300d7a4187fd320c30387bde92dd86655b6df1fa6260977b7a4d4dc8e030e9de622e506f4e56c4995ebdd0dba479fc8c1b", // https://www.shirt.sh
      ],
      instructions: LLMS_TXT,
    },
    {
      status: 200,
      headers: {
        "Content-Type": "application/json",
        // Allow cross-origin requests for discovery
        "Access-Control-Allow-Origin": "*",
      },
    },
  );
}
