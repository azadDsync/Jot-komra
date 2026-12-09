"use client";

import Script from "next/script";
import { usePathname } from "next/navigation";
import { useEffect, useState, useSyncExternalStore } from "react";

const CONSENT_STORAGE_KEY = "komra-analytics-consent";
const CONSENT_CHANGE_EVENT = "komra:analytics-consent-change";
const measurementId = process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID;
const validMeasurementId =
  measurementId && /^G-[A-Z0-9]+$/.test(measurementId)
    ? measurementId
    : undefined;

type AnalyticsConsentValue = "accepted" | "rejected" | null;

function getConsentSnapshot(): AnalyticsConsentValue {
  const savedConsent = window.localStorage.getItem(CONSENT_STORAGE_KEY);
  return savedConsent === "accepted" || savedConsent === "rejected"
    ? savedConsent
    : null;
}

function subscribeToConsent(callback: () => void) {
  window.addEventListener(CONSENT_CHANGE_EVENT, callback);
  window.addEventListener("storage", callback);
  return () => {
    window.removeEventListener(CONSENT_CHANGE_EVENT, callback);
    window.removeEventListener("storage", callback);
  };
}

function getServerConsentSnapshot(): AnalyticsConsentValue {
  return null;
}

function updateConsent(value: AnalyticsConsentValue) {
  if (value) {
    window.localStorage.setItem(CONSENT_STORAGE_KEY, value);
  } else {
    window.localStorage.removeItem(CONSENT_STORAGE_KEY);
  }
  window.dispatchEvent(new Event(CONSENT_CHANGE_EVENT));
}

declare global {
  interface Window {
    dataLayer: unknown[];
    gtag: (...args: unknown[]) => void;
  }
}

export function AnalyticsConsent() {
  const consent = useSyncExternalStore(
    subscribeToConsent,
    getConsentSnapshot,
    getServerConsentSnapshot,
  );
  const [loaded, setLoaded] = useState(false);
  const pathname = usePathname();

  useEffect(() => {
    if (!validMeasurementId) return;
    const managePreferences = () => {
      updateConsent(null);
    };
    window.addEventListener("komra:manage-analytics", managePreferences);
    return () =>
      window.removeEventListener("komra:manage-analytics", managePreferences);
  }, []);

  useEffect(() => {
    if (!loaded || consent === null) return;
    window.gtag("consent", "update", {
      analytics_storage: consent === "accepted" ? "granted" : "denied",
    });
  }, [consent, loaded]);

  useEffect(() => {
    if (consent !== "accepted" || !loaded) return;
    window.gtag("event", "page_view", { page_path: pathname });
  }, [consent, loaded, pathname]);

  if (!validMeasurementId) return null;

  return (
    <>
      {consent === "accepted" && (
        <>
          <Script
            id="google-analytics-init"
            strategy="afterInteractive"
            dangerouslySetInnerHTML={{
              __html: `window.dataLayer = window.dataLayer || []; window.gtag = function(){window.dataLayer.push(arguments);}; window.gtag('consent', 'default', { analytics_storage: 'denied' }); window.gtag('js', new Date()); window.gtag('config', '${validMeasurementId}', { send_page_view: false });`,
            }}
          />
          <Script
            id="google-analytics"
            src={`https://www.googletagmanager.com/gtag/js?id=${validMeasurementId}`}
            strategy="afterInteractive"
            onReady={() => setLoaded(true)}
          />
        </>
      )}

      {consent === null && (
        <aside
          aria-label="Analytics preferences"
          className="fixed inset-x-4 bottom-4 z-[100] mx-auto max-w-3xl rounded-2xl border border-[#26201c]/15 bg-[#fffdf8] p-5 text-[#26201c] shadow-xl"
        >
          <p className="font-semibold">Help improve Jot Komra</p>
          <p className="mt-1 text-sm leading-6 text-[#544a42]">
            With your permission, Google Analytics will collect website usage
            data. Your notes and workspace content are not included. You can
            change your choice on the privacy page.
          </p>
          <div className="mt-4 flex flex-wrap gap-3">
            <button
              className="rounded-full bg-[#2b2420] px-4 py-2 text-sm font-medium text-white"
              onClick={() => updateConsent("accepted")}
              type="button"
            >
              Allow analytics
            </button>
            <button
              className="rounded-full border border-[#26201c]/25 px-4 py-2 text-sm font-medium"
              onClick={() => updateConsent("rejected")}
              type="button"
            >
              Reject analytics
            </button>
          </div>
        </aside>
      )}
    </>
  );
}

export function AnalyticsPreferencesButton() {
  if (!validMeasurementId) {
    return (
      <p className="mt-4 text-sm text-[#7c7065]">
        Analytics is not currently configured for this site.
      </p>
    );
  }

  return (
    <button
      className="mt-4 rounded-full border border-[#26201c]/25 px-4 py-2 text-sm font-medium hover:bg-[#26201c]/5"
      onClick={() =>
        window.dispatchEvent(new Event("komra:manage-analytics"))
      }
      type="button"
    >
      Manage analytics preferences
    </button>
  );
}
