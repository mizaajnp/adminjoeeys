import { runPaymentWorkerTick } from "@/lib/services/reconciliationService";

/** Serial ticks prevent overlapping work; leases protect multiple worker hosts. */
export function startPaymentWorker(): () => Promise<void> {
  let stopped = false;
  let wake: (() => void) | undefined;
  const done = (async () => {
    while (!stopped) {
      const started = Date.now();
      try { await runPaymentWorkerTick(); }
      catch (error) { console.error("[PAYMENT_WORKER_ERROR]", error); }
      if (!stopped) {
        await new Promise<void>((resolve) => {
          const timer = setTimeout(resolve, Math.max(0, 3_000 - (Date.now() - started)));
          wake = () => { clearTimeout(timer); resolve(); };
        });
      }
    }
  })();
  return async () => { stopped = true; wake?.(); await done; };
}
