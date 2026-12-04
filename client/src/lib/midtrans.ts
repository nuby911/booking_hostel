export interface SnapPayResult {
  order_id?: string;
  transaction_status?: string;
  payment_type?: string;
  status_message?: string;
}

export interface SnapPayCallbacks {
  onSuccess?: (result: SnapPayResult) => void;
  onPending?: (result: SnapPayResult) => void;
  onError?: (result: SnapPayResult) => void;
  onClose?: () => void;
}

interface MidtransSnapGlobal {
  pay(snapToken: string, callbacks?: SnapPayCallbacks): void;
}

declare global {
  interface Window {
    snap?: MidtransSnapGlobal;
  }
}

const SNAP_SCRIPT_ID = "midtrans-snap-script";
const SNAP_SANDBOX_URL = "https://app.sandbox.midtrans.com/snap/snap.js";
const SNAP_PRODUCTION_URL = "https://app.midtrans.com/snap/snap.js";

let loadingPromise: Promise<MidtransSnapGlobal> | null = null;

export function loadMidtransSnap(): Promise<MidtransSnapGlobal> {
  if (typeof window === "undefined") {
    return Promise.reject(new Error("Midtrans Snap hanya tersedia di browser"));
  }

  if (window.snap) {
    return Promise.resolve(window.snap);
  }

  if (loadingPromise) {
    return loadingPromise;
  }

  const clientKey = import.meta.env.VITE_MIDTRANS_CLIENT_KEY;
  if (!clientKey) {
    return Promise.reject(new Error("VITE_MIDTRANS_CLIENT_KEY belum disetel"));
  }

  const isProd = import.meta.env.VITE_MIDTRANS_IS_PRODUCTION === "true";
  const src = isProd ? SNAP_PRODUCTION_URL : SNAP_SANDBOX_URL;

  loadingPromise = new Promise<MidtransSnapGlobal>((resolve, reject) => {
    const existing = document.getElementById(SNAP_SCRIPT_ID) as HTMLScriptElement | null;
    if (existing) {
      existing.addEventListener("load", () => {
        if (window.snap) resolve(window.snap);
        else {
          loadingPromise = null;
          reject(new Error("Midtrans Snap gagal dimuat"));
        }
      });
      existing.addEventListener("error", () => {
        loadingPromise = null;
        reject(new Error("Gagal memuat script Midtrans Snap"));
      });
      return;
    }

    const script = document.createElement("script");
    script.id = SNAP_SCRIPT_ID;
    script.src = src;
    script.async = true;
    script.setAttribute("data-client-key", clientKey);

    script.onload = () => {
      if (window.snap) {
        resolve(window.snap);
      } else {
        loadingPromise = null;
        reject(new Error("Midtrans Snap gagal diinisialisasi"));
      }
    };

    script.onerror = () => {
      script.remove();
      loadingPromise = null;
      reject(new Error("Gagal memuat popup pembayaran Midtrans"));
    };

    document.body.appendChild(script);
  });

  return loadingPromise;
}

export async function openSnapPayment(
  snapToken: string,
  callbacks: SnapPayCallbacks = {},
): Promise<void> {
  const snap = await loadMidtransSnap();
  snap.pay(snapToken, callbacks);
}
