/**
 * Central registry for all x402 resources in the API.
 * This file is used by the .well-known/x402 discovery endpoint.
 */

export interface X402Resource {
  method: string;
  path: string;
}

/**
 * Returns all x402 resources available in the API.
 * Dynamically builds the full URLs based on the provided base URL.
 */
export function getX402Resources(baseUrl: string): string[] {
  const resources: X402Resource[] = [
    {
      method: "POST",
      path: "/api/shirts",
    },
    {
      method: "POST",
      path: "/api/shirts/from-image",
    },
  ];

  return resources.map((resource) => `${resource.method} ${baseUrl}${resource.path}`);
}
