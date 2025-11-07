/**
 * Retry configuration options
 */
export interface RetryOptions {
  maxAttempts: number;
  initialDelay: number;
  maxDelay: number;
  backoffMultiplier: number;
  jitter: boolean;
  retryOn?: (error: Error) => boolean;
}

/**
 * Default retry configuration
 */
export const DEFAULT_RETRY_OPTIONS: RetryOptions = {
  maxAttempts: 3,
  initialDelay: 1000, // 1 second
  maxDelay: 30000, // 30 seconds
  backoffMultiplier: 2,
  jitter: true,
  retryOn: () => true, // Always retry on any error
};

/**
 * Calculate delay with exponential backoff and optional jitter
 */
function calculateDelay(attempt: number, options: RetryOptions): number {
  const exponentialDelay = options.initialDelay * Math.pow(options.backoffMultiplier, attempt - 1);
  const delay = Math.min(exponentialDelay, options.maxDelay);

  if (options.jitter) {
    // Add random jitter (±25% of the delay)
    const jitterAmount = delay * 0.25;
    return delay + (Math.random() - 0.5) * 2 * jitterAmount;
  }

  return delay;
}

/**
 * Sleep for the specified number of milliseconds
 */
function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Retry an async function with exponential backoff
 */
export async function withRetry<T>(
  fn: () => Promise<T>,
  options: Partial<RetryOptions> = {},
  context?: string,
): Promise<T> {
  const config = { ...DEFAULT_RETRY_OPTIONS, ...options };
  let lastError: Error;

  for (let attempt = 1; attempt <= config.maxAttempts; attempt++) {
    try {
      const result = await fn();

      if (attempt > 1) {
        console.log(`[Retry] ${context || "Operation"} succeeded on attempt ${attempt}`);
      }

      return result;
    } catch (error) {
      // Print error as reliably as possible without try/catch
      let safeMsg: string;
      if (error instanceof Error) {
        safeMsg = error.stack || error.message || String(error);
      } else if (typeof error === "object") {
        safeMsg = JSON.stringify(error, null, 2);
      } else {
        safeMsg = String(error);
      }
      console.error(`[Retry] ${context || "Operation"} failed with error:`, safeMsg);
      lastError = error instanceof Error ? error : new Error(String(error));

      // Check if we should retry this error
      if (!config.retryOn!(lastError)) {
        console.log(
          `[Retry] ${context || "Operation"} failed with non-retryable error:`,
          lastError.message,
          JSON.stringify(lastError, null, 2),
        );
        throw lastError;
      }

      // If this is the last attempt, throw the error
      if (attempt === config.maxAttempts) {
        console.log(
          `[Retry] ${context || "Operation"} failed after ${config.maxAttempts} attempts:`,
          lastError.message,
        );
        throw lastError;
      }

      // Calculate delay and wait before retrying
      const delay = calculateDelay(attempt, config);
      console.log(
        `[Retry] ${context || "Operation"} failed on attempt ${attempt}, retrying in ${Math.round(delay)}ms:`,
        lastError.message,
      );

      await sleep(delay);
    }
  }

  throw lastError!;
}

/**
 * Retry configuration presets for different types of operations
 */
export const RETRY_PRESETS = {
  // Fast operations like API calls
  API_CALL: {
    maxAttempts: 3,
    initialDelay: 500,
    maxDelay: 5000,
    backoffMultiplier: 2,
    jitter: true,
  } as RetryOptions,

  // Image generation operations (longer delays)
  IMAGE_GENERATION: {
    maxAttempts: 3,
    initialDelay: 2000,
    maxDelay: 30000,
    backoffMultiplier: 2,
    jitter: true,
    retryOn: () => true, // Always retry
  } as RetryOptions,

  // Printify operations (external service)
  PRINTIFY_OPERATION: {
    maxAttempts: 4,
    initialDelay: 1500,
    maxDelay: 20000,
    backoffMultiplier: 1.8,
    jitter: true,
    retryOn: () => true, // Always retry
  } as RetryOptions,

  // Overall workflow retry (fewer attempts, longer delays)
  WORKFLOW: {
    maxAttempts: 2,
    initialDelay: 5000,
    maxDelay: 60000,
    backoffMultiplier: 2,
    jitter: true,
  } as RetryOptions,
};
