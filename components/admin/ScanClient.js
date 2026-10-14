
"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";

import {
  Html5Qrcode,
  Html5QrcodeSupportedFormats,
} from "html5-qrcode";

const SCANNER_ID = "purple-qr-reader";

/* =========================================
   QR VALUE EXTRACTION
========================================= */

function extractQRCode(value) {
  if (value == null) return null;

  const text = String(value).trim();

  if (!text || text.length > 2048) return null;

  // Event registration and guest pass codes.
  if (/^(ER|GP)-[A-Z0-9]+(?:-[A-Z0-9]+)*$/i.test(text)) {
    return text.toUpperCase();
  }

  // JSON QR payloads.
  try {
    const parsed = JSON.parse(text);

    if (parsed && typeof parsed === "object") {
      const candidate =
        parsed.code ??
        parsed.memberQrCode ??
        parsed.qrCode ??
        parsed.qrToken ??
        parsed.guestPassCode ??
        parsed.registrationCode;

      if (
        typeof candidate === "string" ||
        typeof candidate === "number"
      ) {
        return extractQRCode(String(candidate));
      }

      if (
        String(parsed.type || "").toUpperCase() === "MEMBER" &&
        parsed.memberId
      ) {
        return String(parsed.memberId).trim() || null;
      }

      return null;
    }
  } catch {
    // Continue with URL or raw token parsing.
  }

  // URLs containing recognized QR parameters.
  try {
    const url = new URL(text);

    const parameterNames = [
      "code",
      "memberQrCode",
      "qrCode",
      "qrToken",
      "guestPassCode",
      "registrationCode",
    ];

    for (const name of parameterNames) {
      const candidate = url.searchParams.get(name);

      if (candidate) {
        return extractQRCode(candidate);
      }
    }

    const pathMatch = url.pathname.match(
      /(?:^|\/)((?:ER|GP)-[A-Z0-9]+(?:-[A-Z0-9]+)*)(?:\/|$)/i
    );

    if (pathMatch) {
      return pathMatch[1].toUpperCase();
    }

    return null;
  } catch {
    // Not a URL; treat it as a possible universal member QR token.
  }

  // Supports permanent member QR values such as UUIDs.
  if (
    text.length <= 512 &&
    !/[\u0000-\u001F\u007F]/.test(text)
  ) {
    return text;
  }

  return null;
}

/* =========================================
   EVENT ID
========================================= */

function getEventId() {
  if (typeof window === "undefined") return "";

  return (
    new URLSearchParams(window.location.search).get("eventId") || ""
  );
}

/* =========================================
   SCANNER COMPONENT
========================================= */

export default function ScanClient() {
  const scannerRef = useRef(null);

  // Prevent overlapping API requests.
  const processingRef = useRef(false);

  // Successful QR codes are ignored for this camera session.
  const processedCodesRef = useRef(new Set());

  // Throttle repeated scans of unsuccessful codes.
  const lastAttemptRef = useRef(new Map());

  const mountedRef = useRef(false);

  const [scanning, setScanning] = useState(false);
  const [checking, setChecking] = useState(false);
  const [code, setCode] = useState("");
  const [manualCode, setManualCode] = useState("");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [result, setResult] = useState(null);
  const [eventId, setEventId] = useState("");

  /* =========================================
     LOAD EVENT ID
  ========================================= */

  useEffect(() => {
    mountedRef.current = true;
    setEventId(getEventId());

    return () => {
      mountedRef.current = false;

      const scanner = scannerRef.current;
      scannerRef.current = null;

      if (scanner) {
        if (scanner.isScanning) {
          scanner.stop().catch(() => {});
        }

        scanner.clear().catch(() => {});
      }
    };
  }, []);

  /* =========================================
     STOP CAMERA
     Only used for manual stop / cleanup.
     Never call this after an ordinary scan.
  ========================================= */

  const stopScanner = useCallback(async () => {
    const scanner = scannerRef.current;

    if (!scanner) {
      if (mountedRef.current) {
        setScanning(false);
      }
      return;
    }

    try {
      if (scanner.isScanning) {
        await scanner.stop();
      }
    } catch (err) {
      console.warn("Could not stop camera:", err);
    }

    try {
      await scanner.clear();
    } catch (err) {
      console.warn("Could not clear scanner:", err);
    }

    if (scannerRef.current === scanner) {
      scannerRef.current = null;
    }

    if (mountedRef.current) {
      setScanning(false);
    }
  }, []);

  /* =========================================
     CHECK IN
     Camera remains active while this runs.
  ========================================= */

  const checkInCode = useCallback(
    async (value) => {
      if (processingRef.current) return;

      if (!eventId) {
        setError(
          "No event selected. Open this scanner with ?eventId=EVENT_ID."
        );
        return;
      }

      if (!value) {
        setError("Please scan or enter a QR code.");
        return;
      }

      processingRef.current = true;

      if (mountedRef.current) {
        setChecking(true);
        setError("");
        setSuccess("");
        setResult(null);
        setCode(value);
      }

      let succeeded = false;

      try {
        const response = await fetch(
          "/api/admin/scan/check-in",
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
            },
            body: JSON.stringify({
              code: value,
              eventId,
            }),
          }
        );

        const data = await response.json();

        if (!response.ok || !data.success) {
          throw new Error(
            data.message || "Failed to process check-in."
          );
        }

        succeeded = true;

        // Remember successful codes to avoid duplicate check-ins
        // when the same QR remains in front of the camera.
        processedCodesRef.current.add(value);

        if (mountedRef.current) {
          setResult(data.data || null);

          setSuccess(
            data.type === "MEMBER"
              ? "Member checked in successfully. Ready for the next QR."
              : data.type === "GUEST" ||
                  data.type === "GUEST_PASS"
                ? "Guest checked in successfully. Ready for the next QR."
                : (data.message ||
                    "Check-in completed successfully.") +
                    " Ready for the next QR."
          );

          setManualCode("");
        }
      } catch (err) {
        console.error("CHECK-IN ERROR:", err);

        if (mountedRef.current) {
          setError(
            err.message || "Failed to process check-in."
          );
        }
      } finally {
        // Allow the next QR to be processed.
        processingRef.current = false;

        if (mountedRef.current) {
          setChecking(false);
        }

        // Failed QR values can be retried after the cooldown.
        if (!succeeded) {
          lastAttemptRef.current.set(value, Date.now());
        }
      }
    },
    [eventId]
  );

  /* =========================================
     HANDLE DECODED QR
     DO NOT stop or clear the camera here.
  ========================================= */

  const handleQRCode = useCallback(
    async (decodedText) => {
      if (processingRef.current) return;

      const value = extractQRCode(decodedText);

      // Ignore unrelated QR codes.
      if (!value) return;

      // Ignore a successfully checked-in QR during this session.
      if (processedCodesRef.current.has(value)) return;

      // Avoid repeatedly calling the API for rejected QR codes.
      const lastAttempt =
        lastAttemptRef.current.get(value) || 0;

      if (Date.now() - lastAttempt < 2500) return;

      // Mark before awaiting to prevent repeated callbacks.
      lastAttemptRef.current.set(value, Date.now());

      // Camera stays on while the API request runs.
      await checkInCode(value);
    },
    [checkInCode]
  );

  /* =========================================
     START CAMERA
  ========================================= */

  const startScanner = useCallback(async () => {
    if (scannerRef.current || processingRef.current) return;

    setError("");
    setSuccess("");
    setResult(null);

    if (!eventId) {
      setError(
        "No event selected. Open this page with ?eventId=EVENT_ID."
      );
      return;
    }

    let scanner = null;

    try {
      scanner = new Html5Qrcode(SCANNER_ID, {
        formatsToSupport: [
          Html5QrcodeSupportedFormats.QR_CODE,
        ],
        verbose: false,
      });

      scannerRef.current = scanner;

      await scanner.start(
        { facingMode: "environment" },
        {
          fps: 10,

          qrbox: (width, height) => {
            const size = Math.floor(
              Math.min(width, height, 300) * 0.8
            );

            return {
              width: size,
              height: size,
            };
          },

          aspectRatio: 1,
        },

        // Each successful decode goes through duplicate protection.
        async (decodedText) => {
          await handleQRCode(decodedText);
        },

        // Ignore normal frame-by-frame decode failures.
        () => {}
      );

      if (mountedRef.current) {
        setScanning(true);
      }
    } catch (err) {
      console.error("QR SCANNER ERROR:", err);

      if (scanner) {
        try {
          if (scanner.isScanning) {
            await scanner.stop();
          }
        } catch {}

        try {
          await scanner.clear();
        } catch {}

        if (scannerRef.current === scanner) {
          scannerRef.current = null;
        }
      }

      if (mountedRef.current) {
        setScanning(false);
        setError(
          err.message ||
            "Unable to open camera. Check browser permissions and HTTPS."
        );
      }
    }
  }, [eventId, handleQRCode]);

  /* =========================================
     MANUAL CHECK-IN
  ========================================= */

  async function handleManualSubmit(event) {
    event.preventDefault();

    const value = extractQRCode(manualCode);

    if (!value) {
      setError(
        "Enter a valid member, event registration, or guest pass QR value."
      );
      return;
    }

    await checkInCode(value);
  }

  /* =========================================
     RESET RESULTS
     Keep camera running if it is already on.
  ========================================= */

  function resetResults() {
    setCode("");
    setManualCode("");
    setError("");
    setSuccess("");
    setResult(null);
  }

  /* =========================================
     UI
  ========================================= */

  return (
    <main className="font-sans space-y-6 text-white">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">
            Purple QR Scanner
          </h1>

          <p className="mt-1 text-sm text-white/60">
            Scan member and guest QR codes continuously.
          </p>
        </div>

        <button
          type="button"
          onClick={resetResults}
          className="rounded-xl border border-white/15 px-4 py-2 text-sm"
        >
          Clear results
        </button>
      </header>

      {!eventId && (
        <div className="rounded-xl border border-amber-400/30 bg-amber-400/10 p-4 text-sm text-amber-200">
          No event selected. Open this page with
          {" "}
          <code>?eventId=YOUR_PUBLISHED_EVENT_ID</code>.
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-red-400/30 bg-red-400/10 p-4 text-sm text-red-200"
        >
          {error}
        </div>
      )}

      {success && (
        <div
          role="status"
          className="rounded-xl border border-lime-400/30 bg-lime-400/10 p-4 text-sm text-lime-200"
        >
          {success}
        </div>
      )}

      <div className="grid gap-6 md:grid-cols-2">
        {/* CAMERA */}
        <section className="space-y-4 rounded-2xl border border-white/10 bg-white/[0.03] p-5">
          <div className="flex items-center justify-between gap-3">
            <h2 className="font-semibold">Camera scanner</h2>

            <span
              className={`rounded-full px-3 py-1 text-xs ${
                scanning
                  ? "bg-lime-300/10 text-lime-300"
                  : "bg-white/10 text-white/50"
              }`}
            >
              {scanning ? "Camera on" : "Camera off"}
            </span>
          </div>

          <div className="overflow-hidden rounded-xl bg-black">
            <div
              id={SCANNER_ID}
              className="min-h-[300px] w-full"
            />
          </div>

          {checking && (
            <div className="rounded-lg bg-white/5 p-3 text-sm text-white/70">
              Processing check-in. Keep the next QR ready.
            </div>
          )}

          {!scanning ? (
            <button
              type="button"
              onClick={startScanner}
              disabled={checking || !eventId}
              className="w-full rounded-xl bg-lime-300 px-4 py-3 font-semibold text-black disabled:opacity-40"
            >
              Start camera
            </button>
          ) : (
            <button
              type="button"
              onClick={stopScanner}
              className="w-full rounded-xl border border-white/15 px-4 py-3"
            >
              Stop camera
            </button>
          )}

          <div className="rounded-xl border border-white/10 bg-black/20 p-3">
            <p className="text-xs text-white/50">
              Last scanned value
            </p>

            <p className="mt-1 break-all text-sm">
              {code || "Waiting for QR..."}
            </p>
          </div>

          <p className="text-xs leading-5 text-white/40">
            Keep the camera open and present each QR in turn.
            Successful QR codes are ignored if scanned again
            during this camera session.
          </p>
        </section>

        {/* MANUAL INPUT AND RESULT */}
        <section className="space-y-4 rounded-2xl border border-white/10 bg-white/[0.03] p-5">
          <h2 className="font-semibold">Manual check-in</h2>

          <form
            onSubmit={handleManualSubmit}
            className="space-y-3"
          >
            <input
              value={manualCode}
              onChange={(event) =>
                setManualCode(event.target.value)
              }
              placeholder="Enter the exact QR value"
              autoComplete="off"
              className="w-full rounded-xl border border-white/15 bg-black/30 px-4 py-3 text-sm outline-none focus:border-lime-300"
            />

            <button
              type="submit"
              disabled={checking || !eventId}
              className="w-full rounded-xl bg-lime-300 px-4 py-3 font-semibold text-black disabled:opacity-40"
            >
              {checking ? "Processing..." : "Check in"}
            </button>
          </form>

          {result && (
            <div className="space-y-3 rounded-xl border border-white/10 bg-black/20 p-4 text-sm">
              <h3 className="font-semibold">
                Latest check-in
              </h3>

              {result.member && (
                <p>
                  <span className="text-white/50">Member:</span>{" "}
                  {result.member.name ||
                    result.member.id ||
                    "Member"}
                </p>
              )}

              {result.guest && (
                <p>
                  <span className="text-white/50">Guest:</span>{" "}
                  {result.guest.name || "Guest"}
                </p>
              )}

              {result.event && (
                <p>
                  <span className="text-white/50">Event:</span>{" "}
                  {result.event.name || "Selected event"}
                </p>
              )}

              {result.membership && (
                <p>
                  <span className="text-white/50">
                    Membership:
                  </span>{" "}
                  {result.membership.plan || "Active"}
                </p>
              )}

              {result.clubId && (
                <p>
                  <span className="text-white/50">Club ID:</span>{" "}
                  {result.clubId}
                </p>
              )}
            </div>
          )}

          {!result && !checking && (
            <div className="rounded-xl border border-dashed border-white/10 p-8 text-center text-sm text-white/40">
              Check-in details will appear here after a successful scan.
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
