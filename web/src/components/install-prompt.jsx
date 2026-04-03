import { useEffect, useState } from "react";
import { Download, Share, Smartphone } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

const STORAGE_KEY = "onlyanime-install-prompt-v1";

function isStandalone() {
  return window.matchMedia("(display-mode: standalone)").matches || window.navigator.standalone;
}

function isHandheldDevice() {
  return /android|iphone|ipad|ipod/i.test(window.navigator.userAgent) || window.innerWidth <= 1024;
}

function isIosSafari() {
  const userAgent = window.navigator.userAgent;
  return /iphone|ipad|ipod/i.test(userAgent) && /safari/i.test(userAgent) && !/crios|fxios|edgios/i.test(userAgent);
}

export function InstallPrompt() {
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState("native");
  const [deferredPrompt, setDeferredPrompt] = useState(null);

  useEffect(() => {
    if (typeof window === "undefined") return undefined;
    if (!isHandheldDevice()) return undefined;
    if (isStandalone()) return undefined;
    if (window.localStorage.getItem(STORAGE_KEY)) return undefined;

    const showIosHint = isIosSafari();
    let timerId = null;

    function handleBeforeInstallPrompt(event) {
      event.preventDefault();
      setDeferredPrompt(event);
      setMode("native");
      timerId = window.setTimeout(() => setOpen(true), 1400);
    }

    function handleInstalled() {
      window.localStorage.setItem(STORAGE_KEY, "installed");
      setOpen(false);
      setDeferredPrompt(null);
    }

    window.addEventListener("beforeinstallprompt", handleBeforeInstallPrompt);
    window.addEventListener("appinstalled", handleInstalled);

    if (showIosHint) {
      timerId = window.setTimeout(() => {
        setMode("ios");
        setOpen(true);
      }, 1800);
    }

    return () => {
      if (timerId) window.clearTimeout(timerId);
      window.removeEventListener("beforeinstallprompt", handleBeforeInstallPrompt);
      window.removeEventListener("appinstalled", handleInstalled);
    };
  }, []);

  async function handleInstall() {
    if (!deferredPrompt) return;

    deferredPrompt.prompt();
    const choice = await deferredPrompt.userChoice;
    window.localStorage.setItem(STORAGE_KEY, choice.outcome === "accepted" ? "accepted" : "dismissed");
    setOpen(false);
    setDeferredPrompt(null);
  }

  function dismissPrompt() {
    window.localStorage.setItem(STORAGE_KEY, "dismissed");
    setOpen(false);
  }

  if (!open) return null;

  return (
    <div className="fixed inset-x-4 bottom-4 z-50 mx-auto max-w-md">
      <Card className="rounded-[1.75rem] border-border/80 bg-popover/92 p-5 shadow-2xl shadow-black/25">
        <div className="flex items-start gap-4">
          <div className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-primary/15 text-primary">
            {mode === "ios" ? <Share className="size-5" /> : <Download className="size-5" />}
          </div>

          <div className="min-w-0 flex-1 space-y-3">
            <div>
              <div className="text-sm font-semibold uppercase tracking-[0.18em] text-orange-200">
                Install OnlyAnime
              </div>
              <div className="mt-1 text-base font-semibold text-foreground">
                Save the app to your phone for faster opening and better slow-network support.
              </div>
            </div>

            {mode === "ios" ? (
              <div className="space-y-2 text-sm leading-6 text-muted-foreground">
                <p>On iPhone or iPad, tap <span className="font-semibold text-foreground">Share</span> and then choose <span className="font-semibold text-foreground">Add to Home Screen</span>.</p>
                <div className="inline-flex items-center gap-2 rounded-full border border-border/70 bg-background/65 px-3 py-1.5 text-xs font-semibold uppercase tracking-[0.18em] text-muted-foreground">
                  <Smartphone className="size-3.5" />
                  Shows once only
                </div>
              </div>
            ) : (
              <p className="text-sm leading-6 text-muted-foreground">
                Install the app to keep a faster app shell on your device and make repeat visits feel more stable on slower internet.
              </p>
            )}

            <div className="flex gap-3">
              {mode === "native" ? (
                <Button className="rounded-2xl" onClick={handleInstall}>
                  Install App
                </Button>
              ) : null}
              <Button className="rounded-2xl" onClick={dismissPrompt} variant="outline">
                Not now
              </Button>
            </div>
          </div>
        </div>
      </Card>
    </div>
  );
}
