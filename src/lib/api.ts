export class ApiError extends Error {
  constructor(readonly code: string, readonly status?: number) {
    super(code);
  }
}

export async function api<T = { ok: true }>(method: string, path: string, data?: unknown): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`/api/${path}`, {
      method,
      credentials: "include",
      headers: { "x-itube": "1", ...(data ? { "content-type": "application/json" } : {}) },
      body: data ? JSON.stringify(data) : undefined,
      keepalive: path.endsWith("/end"),
    });
  } catch {
    throw new ApiError("network");
  }
  const result = (await response.json().catch(() => ({}))) as T & { error?: string };
  if (!response.ok) throw new ApiError(result.error ?? "server", response.status);
  return result;
}

export function uploadFile(kind: "video" | "thumb" | "avatar", file: Blob, onProgress?: (percent: number) => void) {
  return new Promise<string>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", `/api/upload?kind=${kind}`);
    xhr.setRequestHeader("x-itube", "1");
    xhr.setRequestHeader("content-type", "application/octet-stream");
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable) onProgress?.(Math.round((event.loaded / event.total) * 100));
    };
    xhr.onerror = () => reject(new ApiError("network"));
    xhr.onload = () => {
      let result: { file?: string; error?: string } = {};
      try {
        result = JSON.parse(xhr.responseText) as typeof result;
      } catch {
        // a proxy may answer with HTML
      }
      if (xhr.status === 200 && result.file) resolve(result.file);
      else reject(new ApiError(result.error ?? (xhr.status === 413 ? "too_large" : "server")));
    };
    xhr.send(file);
  });
}
