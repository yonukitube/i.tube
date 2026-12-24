import { createFileRoute } from "@tanstack/react-router";

const handler = async ({ request }: { request: Request }) => (await import("@/backend/router")).handle(request);

export const Route = createFileRoute("/api/$")({
  server: {
    handlers: { GET: handler, HEAD: handler, POST: handler, PUT: handler, PATCH: handler, DELETE: handler },
  },
});
