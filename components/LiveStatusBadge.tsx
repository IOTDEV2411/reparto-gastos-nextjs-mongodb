"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  SSE_HEARTBEAT_TIMEOUT_MS,
  resolveSseConnectedTransition,
  resolveSseErrorTransition,
  resolveSseHeartbeatTimeoutTransition,
  type SseConnectionState,
} from "@/lib/sse-state";

interface LiveStatusBadgeProps {
  groupSlug: string;
}

const REFRESH_DEBOUNCE_MS = 100;

export function LiveStatusBadge({ groupSlug }: LiveStatusBadgeProps) {
  const router = useRouter();
  const [status, setStatus] = useState<SseConnectionState>("reconnecting");
  const [reconnectAttempt, setReconnectAttempt] = useState(0);
  const needsReconcileRef = useRef(false);

  useEffect(() => {
    let disposed = false;
    const url = `/api/grupos/${encodeURIComponent(groupSlug)}/events`;
    const eventSource = new EventSource(url);
    let refreshTimer: ReturnType<typeof setTimeout> | null = null;
    let watchdogTimer: ReturnType<typeof setTimeout> | null = null;

    const clearWatchdog = () => {
      if (watchdogTimer !== null) {
        clearTimeout(watchdogTimer);
        watchdogTimer = null;
      }
    };

    const scheduleRefresh = () => {
      if (refreshTimer !== null) {
        clearTimeout(refreshTimer);
      }
      refreshTimer = setTimeout(() => {
        refreshTimer = null;
        if (!disposed) {
          router.refresh();
        }
      }, REFRESH_DEBOUNCE_MS);
    };

    const resetWatchdog = () => {
      clearWatchdog();
      watchdogTimer = setTimeout(() => {
        if (disposed) return;
        const next = resolveSseHeartbeatTimeoutTransition();
        needsReconcileRef.current = next.needsReconcile;
        setStatus(next.status);
        eventSource.close();
        setReconnectAttempt((count) => count + 1);
      }, SSE_HEARTBEAT_TIMEOUT_MS);
    };

    const handleOpen = () => {
      if (disposed) return;
      // No pasamos a "live" aquí: solo confirmamos "En vivo" al recibir un
      // payload validado del servidor (connected, heartbeat o evento de dominio).
      resetWatchdog();
    };

    const handleConnected = () => {
      if (disposed) return;
      const next = resolveSseConnectedTransition(needsReconcileRef.current);
      needsReconcileRef.current = next.needsReconcile;
      setStatus(next.status);
      resetWatchdog();
      if (next.shouldRefresh) {
        scheduleRefresh();
      }
    };

    const handleHeartbeat = () => {
      if (disposed) return;
      setStatus("live");
      resetWatchdog();
    };

    const handleDomainChange = () => {
      if (disposed) return;
      setStatus("live");
      resetWatchdog();
      scheduleRefresh();
    };

    const handleError = () => {
      if (disposed) return;
      clearWatchdog();
      const next = resolveSseErrorTransition(eventSource.readyState);
      needsReconcileRef.current = next.needsReconcile;
      setStatus(next.status);
    };

    const handleOffline = () => {
      if (disposed) return;
      clearWatchdog();
      needsReconcileRef.current = true;
      setStatus("disconnected");
    };

    const handleOnline = () => {
      if (disposed) return;
      clearWatchdog();
      needsReconcileRef.current = true;
      setStatus("reconnecting");
      eventSource.close();
      setReconnectAttempt((count) => count + 1);
    };

    resetWatchdog();
    eventSource.addEventListener("open", handleOpen);
    eventSource.addEventListener("error", handleError);
    eventSource.addEventListener("connected", handleConnected);
    eventSource.addEventListener("heartbeat", handleHeartbeat);
    eventSource.addEventListener("member_added", handleDomainChange);
    eventSource.addEventListener("expense_added", handleDomainChange);
    eventSource.addEventListener("expense_deleted", handleDomainChange);
    window.addEventListener("offline", handleOffline);
    window.addEventListener("online", handleOnline);

    return () => {
      disposed = true;
      clearWatchdog();
      if (refreshTimer !== null) {
        clearTimeout(refreshTimer);
      }
      eventSource.removeEventListener("open", handleOpen);
      eventSource.removeEventListener("error", handleError);
      eventSource.removeEventListener("connected", handleConnected);
      eventSource.removeEventListener("heartbeat", handleHeartbeat);
      eventSource.removeEventListener("member_added", handleDomainChange);
      eventSource.removeEventListener("expense_added", handleDomainChange);
      eventSource.removeEventListener("expense_deleted", handleDomainChange);
      window.removeEventListener("offline", handleOffline);
      window.removeEventListener("online", handleOnline);
      eventSource.close();
    };
  }, [groupSlug, router, reconnectAttempt]);

  const badgeStyles: Record<
    SseConnectionState,
    { container: string; dot: string; label: string }
  > = {
    live: {
      container: "border-emerald-200 bg-emerald-50 text-emerald-800",
      dot: "bg-emerald-500 animate-pulse",
      label: "En vivo",
    },
    reconnecting: {
      container: "border-amber-200 bg-amber-50 text-amber-800",
      dot: "bg-amber-500",
      label: "Reconectando",
    },
    disconnected: {
      container: "border-rose-200 bg-rose-50 text-rose-800",
      dot: "bg-rose-500",
      label: "Desconectado",
    },
  };

  const current = badgeStyles[status];

  return (
    <div className="inline-flex items-center gap-2">
      <span
        role="status"
        aria-live="polite"
        className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold ${current.container}`}
      >
        <span
          aria-hidden="true"
          className={`h-2 w-2 rounded-full ${current.dot}`}
        />
        {current.label}
      </span>

      {status === "disconnected" && (
        <button
          type="button"
          onClick={() => {
            needsReconcileRef.current = true;
            setStatus("reconnecting");
            setReconnectAttempt((count) => count + 1);
          }}
          className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs font-medium text-slate-700 transition hover:bg-slate-50"
        >
          Reintentar
        </button>
      )}
    </div>
  );
}
