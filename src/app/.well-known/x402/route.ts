import { getX402Resources } from "@/lib/x402-registry";
import { NextRequest, NextResponse } from "next/server";

/**
 * X402 Discovery Endpoint
 * Returns a document listing all x402 resources available in this API.
 * Spec: https://x402.dev/protocol
 */
export async function GET(req: NextRequest) {
  // Build the base URL from the request
  const baseUrl = `${req.nextUrl.protocol}//${req.nextUrl.host}`;

  // Get all x402 resources
  const resources = getX402Resources(baseUrl);

  // Return the discovery document
  return NextResponse.json(
    {
      version: 1,
      resources,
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
