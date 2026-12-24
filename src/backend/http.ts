export class HttpError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
  ) {
    super(code);
  }
}

export function json(data: unknown, status = 200, headers: Record<string, string> = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", ...headers },
  });
}

export async function body(request: Request): Promise<Record<string, unknown>> {
  const text = await request.text();
  if (text.length > 200_000) throw new HttpError(413, "too_large");
  try {
    const value: unknown = JSON.parse(text || "{}");
    if (value && typeof value === "object") return value as Record<string, unknown>;
  } catch {
    // handled below
  }
  throw new HttpError(400, "bad_request");
}

/** Trimmed, length-capped text. Keeps newlines only when `multiline`. */
export function text(value: unknown, max: number, multiline = false) {
  if (typeof value !== "string") return "";
  const strip = multiline ? /[\u0000-\u0009\u000B-\u001F\u007F]/g : /[\u0000-\u001F\u007F]/g;
  return value.replace(strip, "").trim().slice(0, max);
}

const hits = new Map<string, number[]>();

export function limit(key: string, max: number, windowMs = 15 * 60 * 1000) {
  const now = Date.now();
  if (hits.size > 5000) hits.clear();
  const recent = (hits.get(key) ?? []).filter((at) => now - at < windowMs);
  if (recent.length >= max) throw new HttpError(429, "too_many");
  recent.push(now);
  hits.set(key, recent);
}
