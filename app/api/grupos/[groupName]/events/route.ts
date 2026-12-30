import { findGroupBySlug } from "@/lib/db/groups";
import {
  isShuttingDown,
  registerStreamCloser,
  subscribe,
} from "@/lib/events";
import type { GroupEventPayload } from "@/lib/types";
import { strictGroupSlugSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const HEARTBEAT_INTERVAL_MS = 10_000;
const RETRY_INTERVAL_MS = 3_000;

function safeDecodeParam(value: string): string | null {
  try {
    return decodeURIComponent(value);
  } catch {
    return null;
  }
}

function formatSseEvent(event: GroupEventPayload): string {
  return `event: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`;
}

function formatHeartbeatEvent(): string {
  const payload = JSON.stringify({ timestamp: new Date().toISOString() });
  return `event: heartbeat\ndata: ${payload}\n\n`;
}

function shuttingDownResponse(): Response {
  return Response.json(
    {
      status: "error",
      code: "SERVER_SHUTTING_DOWN",
      message: "El servidor se está deteniendo. Reintenta en unos segundos.",
    },
    {
      status: 503,
      headers: {
        "Cache-Control": "no-store",
      },
    },
  );
}

export async function GET(
  request: Request,
  context: { params: Promise<{ groupName: string }> },
): Promise<Response> {
  if (isShuttingDown()) {
    return shuttingDownResponse();
  }

  const { groupName } = await context.params;
  const decoded = safeDecodeParam(groupName);

  const parsedSlug =
    decoded !== null ? strictGroupSlugSchema.safeParse(decoded) : null;

  if (!parsedSlug || !parsedSlug.success) {
    return Response.json(
      {
        status: "error",
        code: "INVALID_SLUG",
        message: "El nombre del grupo no tiene un formato válido.",
      },
      {
        status: 400,
        headers: {
          "Cache-Control": "no-store",
        },
      },
    );
  }

  const group = await findGroupBySlug(parsedSlug.data);
  if (!group) {
    return Response.json(
      {
        status: "error",
        code: "GROUP_NOT_FOUND",
        message: "El grupo indicado no existe.",
      },
      {
        status: 404,
        headers: {
          "Cache-Control": "no-store",
        },
      },
    );
  }

  if (isShuttingDown()) {
    return shuttingDownResponse();
  }

  const encoder = new TextEncoder();
  let closed = false;
  let heartbeatTimer: ReturnType<typeof setInterval> | null = null;
  let unsubscribe: (() => void) | null = null;
  let unregisterStreamCloser: (() => void) | null = null;
  let streamController: ReadableStreamDefaultController<Uint8Array> | null =
    null;

  const onAbort = () => {
    cleanup();
  };

  const cleanup = () => {
    if (closed) return;
    closed = true;

    if (heartbeatTimer !== null) {
      clearInterval(heartbeatTimer);
      heartbeatTimer = null;
    }

    if (unsubscribe !== null) {
      unsubscribe();
      unsubscribe = null;
    }

    if (unregisterStreamCloser !== null) {
      unregisterStreamCloser();
      unregisterStreamCloser = null;
    }

    request.signal.removeEventListener("abort", onAbort);

    if (streamController !== null) {
      try {
        streamController.close();
      } catch {
        // El stream ya estaba cerrado o cancelado por el cliente.
      }
      streamController = null;
    }
  };

  const enqueueText = (text: string) => {
    if (closed || streamController === null) return;
    try {
      streamController.enqueue(encoder.encode(text));
    } catch {
      cleanup();
    }
  };

  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      streamController = controller;

      if (request.signal.aborted || isShuttingDown()) {
        cleanup();
        return;
      }

      unsubscribe = subscribe(group.slug, (event) => {
        enqueueText(formatSseEvent(event));
      });

      unregisterStreamCloser = registerStreamCloser(cleanup);
      request.signal.addEventListener("abort", onAbort, { once: true });

      const connectedPayload: GroupEventPayload = {
        type: "connected",
        groupSlug: group.slug,
        timestamp: new Date().toISOString(),
      };
      enqueueText(
        `retry: ${RETRY_INTERVAL_MS}\n\n${formatSseEvent(connectedPayload)}`,
      );

      heartbeatTimer = setInterval(() => {
        enqueueText(formatHeartbeatEvent());
      }, HEARTBEAT_INTERVAL_MS);
      heartbeatTimer.unref?.();
    },
    cancel() {
      cleanup();
    },
  });

  return new Response(stream, {
    status: 200,
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}
