export class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
    public details?: { code?: string; orderId?: string; canContinue?: boolean },
  ) {
    super(message);
    this.name = "ApiError";
  }
}

export async function request<T>(
  path: string,
  options: RequestInit = {},
): Promise<T> {
  const headers = new Headers(options.headers);
  headers.set("Accept", "application/json");
  if (options.body) headers.set("Content-Type", "application/json");

  const url = path.startsWith("http") ? path : path;
  let response: Response;
  try {
    response = await fetch(url, {
      ...options,
      headers,
      credentials: "same-origin",
    });
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") throw error;
    throw new ApiError(
      "Could not reach the Marketplace API on this site. Check that the Marketplace Worker deployment is available.",
      0,
    );
  }

  if (!response.ok) {
    let details: ApiError["details"];
    let message = `Request failed (${response.status})`;
    try {
      const data: unknown = await response.json();
      if (data && typeof data === "object") {
        const result = data as Record<string, unknown>;
        details = {
          code: typeof result.code === "string" ? result.code : undefined,
          orderId: typeof result.orderId === "string" ? result.orderId : undefined,
          canContinue: result.canContinue === true,
        };
      }
      if (
        data &&
        typeof data === "object" &&
        "error" in data &&
        typeof data.error === "string"
      )
        message = data.error;
    } catch {
      /* Preserve status when a proxy returns a non-JSON error. */
    }
    if (response.status === 403) {
      message =
        "Marketplace request was blocked. Confirm MARKETPLACE_ORIGIN in the Worker config matches this site's origin.";
    }
    throw new ApiError(message, response.status, details);
  }

  try {
    return (await response.json()) as T;
  } catch {
    throw new ApiError("Marketplace API returned an invalid JSON response.", response.status);
  }
}

export function post<T>(path: string, body: unknown = {}) {
  return request<T>(path, { method: "POST", body: JSON.stringify(body) });
}

export interface Item {
  previewOnly?: boolean;
  revision?: number | null;
  mediaId?: string | null;
  id: string;
  slug: string;
  title: string;
  summary: string;
  type: string;
  priceMinor: number;
  currency: string;
  creatorName: string;
  creatorSlug: string;
}

export function price(item: Item) {
  if (!item.priceMinor) return item.revision ? "Enquire for details" : "Free";
  // Amounts use ISO 4217 minor units, including currencies with zero/three decimals.
  const formatter = new Intl.NumberFormat("en-GB", {
    style: "currency",
    currency: item.currency,
  });
  const digits = formatter.resolvedOptions().maximumFractionDigits ?? 2;
  return formatter.format(item.priceMinor / 10 ** digits);
}
