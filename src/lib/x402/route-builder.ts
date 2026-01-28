import { NextRequest, NextResponse } from "next/server";
import { z, ZodObject, ZodRawShape } from "zod";
import { withX402, RouteConfig, Network } from "@x402/next";
import { x402Server } from "./server";
import { PAY_TO_ADDRESS, DEFAULT_NETWORK } from "./pricing";

/**
 * Configuration for an x402 route
 */
interface X402RouteConfig<
  TBody extends ZodObject<ZodRawShape>,
  TOutput extends ZodObject<ZodRawShape>,
> {
  priceAmount?: string;
  priceNetwork?: Network;
  bodySchema?: TBody;
  outputSchema?: TOutput;
  routeDescription?: string;
}

/**
 * Handler context passed to the route handler
 */
interface HandlerContext<TBody> {
  body: TBody;
  req: NextRequest;
}

/**
 * Handler result - either success data or failure
 */
type HandlerResult<TOutput> = TOutput | { success: false; error: string };

/**
 * Chainable route builder for x402-protected endpoints
 *
 * Usage:
 * ```ts
 * export const POST = createX402Route()
 *   .price("20.00", "eip155:8453")
 *   .body(CreateShirtBody)
 *   .output(ShirtJob)
 *   .description("AI-generated shirt design + purchase")
 *   .handler(async ({ body }) => {
 *     // ... business logic
 *     if (failed) return { success: false, error: "reason" };
 *     return { id, status: "completed", ... };
 *   });
 * ```
 */
export function createX402Route<
  TBody extends ZodObject<ZodRawShape> = ZodObject<ZodRawShape>,
  TOutput extends ZodObject<ZodRawShape> = ZodObject<ZodRawShape>,
>(config: X402RouteConfig<TBody, TOutput> = {}) {
  return {
    /**
     * Set the price for this endpoint
     */
    price(amount: string, network: Network = DEFAULT_NETWORK) {
      return createX402Route<TBody, TOutput>({
        ...config,
        priceAmount: amount,
        priceNetwork: network,
      });
    },

    /**
     * Set the Zod schema for request body validation
     */
    body<T extends ZodObject<ZodRawShape>>(schema: T) {
      return createX402Route<T, TOutput>({
        ...config,
        bodySchema: schema,
      });
    },

    /**
     * Set the Zod schema for output (for discovery/documentation)
     */
    output<T extends ZodObject<ZodRawShape>>(schema: T) {
      return createX402Route<TBody, T>({
        ...config,
        outputSchema: schema,
      });
    },

    /**
     * Set a description for this endpoint
     */
    description(text: string) {
      return createX402Route<TBody, TOutput>({
        ...config,
        routeDescription: text,
      });
    },

    /**
     * Define the handler function and return the Next.js route handler
     */
    handler(fn: (ctx: HandlerContext<z.infer<TBody>>) => Promise<HandlerResult<z.infer<TOutput>>>) {
      if (!config.priceAmount) {
        throw new Error("x402 route must have a price set");
      }

      // Build the input schema for x402 discovery
      const inputSchema = config.bodySchema ? buildInputSchema(config.bodySchema) : undefined;

      // Build the output schema for x402 discovery
      const outputSchema = config.outputSchema ? z.toJSONSchema(config.outputSchema) : undefined;

      // Create the inner handler that processes the request
      const innerHandler = async (req: NextRequest): Promise<NextResponse> => {
        try {
          // Parse and validate body
          const rawBody = await req.json();

          if (config.bodySchema) {
            const validation = config.bodySchema.safeParse(rawBody);
            if (!validation.success) {
              return NextResponse.json(
                {
                  ok: false,
                  error: {
                    code: "BAD_REQUEST",
                    message: "Invalid request body",
                    details: validation.error.issues,
                  },
                },
                { status: 400 },
              );
            }

            // Execute handler with validated body
            const result = await fn({ body: validation.data, req });

            // Check for explicit failure - return 500 to prevent settlement
            if (isFailure(result)) {
              return NextResponse.json(
                {
                  ok: false,
                  error: {
                    code: "WORKFLOW_FAILED",
                    message: result.error,
                  },
                },
                { status: 500 },
              );
            }

            // Success - return 200 which allows settlement
            return NextResponse.json(result, { status: 200 });
          } else {
            // No body schema, just execute handler
            const result = await fn({ body: rawBody, req });

            if (isFailure(result)) {
              return NextResponse.json(
                {
                  ok: false,
                  error: {
                    code: "WORKFLOW_FAILED",
                    message: result.error,
                  },
                },
                { status: 500 },
              );
            }

            return NextResponse.json(result, { status: 200 });
          }
        } catch (error: unknown) {
          // Exception occurred - return 500 to prevent settlement
          console.error("Error in x402 route handler:", error);
          return NextResponse.json(
            {
              ok: false,
              error: {
                code: "INTERNAL_ERROR",
                message: error instanceof Error ? error.message : "Unknown error",
              },
            },
            { status: 500 },
          );
        }
      };

      // Build the route configuration
      // x402scan expects the "bazaar" extension with info.input/output and schema
      const routeConfig: RouteConfig = {
        accepts: {
          scheme: "exact",
          payTo: PAY_TO_ADDRESS,
          price: `$${config.priceAmount}`,
          network: config.priceNetwork || DEFAULT_NETWORK,
          maxTimeoutSeconds: 300,
        },
        description: config.routeDescription,
        mimeType: "application/json",
        extensions:
          inputSchema || outputSchema
            ? {
                bazaar: {
                  info: {
                    input: inputSchema ? { ...inputSchema, discoverable: true } : undefined,
                    output: outputSchema,
                  },
                  schema: {
                    $schema: "https://json-schema.org/draft/2020-12/schema",
                    type: "object",
                    properties: {
                      input: inputSchema
                        ? {
                            type: "object",
                            description: "HTTP request structure",
                            properties: {
                              type: { const: "http" },
                              method: { const: "POST" },
                              bodyType: { const: "json" },
                              bodyFields: { type: "object" },
                            },
                          }
                        : undefined,
                      output: outputSchema ? { type: "object" } : undefined,
                    },
                  },
                },
              }
            : undefined,
      };

      // Wrap with x402 middleware
      return withX402(innerHandler, routeConfig, x402Server);
    },
  };
}

/**
 * Check if a handler result is a failure
 */
function isFailure(result: unknown): result is { success: false; error: string } {
  return (
    typeof result === "object" &&
    result !== null &&
    "success" in result &&
    (result as { success: unknown }).success === false
  );
}

/**
 * Convert a Zod schema to x402 input schema format
 */
function buildInputSchema(schema: ZodObject<ZodRawShape>) {
  const jsonSchema = z.toJSONSchema(schema);

  return {
    type: "http" as const,
    method: "POST" as const,
    bodyType: "json" as const,
    bodyFields: jsonSchema.properties,
  };
}
