"use client";
import React, { useCallback, useEffect, useImperativeHandle, useRef, useState, forwardRef } from "react";

import { transformToWebContainerFormat } from "../hooks/transformer";
import { CheckCircle, Loader2, RotateCcw, XCircle } from "lucide-react";
import { Progress } from "@/components/ui/progress";
import { Button } from "@/components/ui/button";

import type { TerminalRef } from "./terminal";
import { WebContainer, type WebContainerProcess } from "@webcontainer/api";
import { TemplateFolder } from "@/modules/playground/lib/path-to-json";
import dynamic from "next/dynamic";

const TerminalComponent = dynamic(
  () => import("./terminal"),
  { ssr: false }
);

interface WebContainerPreviewProps {
  templateData: TemplateFolder | null;
  serverUrl: string;
  isLoading: boolean;
  error: string | null;
  instance: WebContainer | null;
  writeFileSync: (path: string, content: string) => Promise<void>;
  // Increment to force a full re-setup (remount + reinstall check + restart).
  // A boolean toggle also works, but a counter can't double-fire.
  forceResetup?: boolean | number;
}

/** Imperative handle for parents (e.g. restart the server after a save). */
export interface WebContainerPreviewHandle {
  restartDevServer: () => Promise<void>;
}

// npm install inside a WebContainer can take minutes for heavy starters
// (react-scripts, next). Fail loudly instead of spinning forever.
const installedManifests = new WeakMap<WebContainer, string>();
const INSTALL_TIMEOUT_MS = 8 * 60 * 1000;
const SERVER_READY_TIMEOUT_MS = 90 * 1000;

const WebContainerPreview = forwardRef<WebContainerPreviewHandle, WebContainerPreviewProps>(function WebContainerPreview({
  templateData,
  error,
  instance,
  isLoading,
  serverUrl,
  writeFileSync,
  forceResetup = 0,
}, ref) {
  void serverUrl;
  void writeFileSync;
  const [previewUrl, setPreviewUrl] = useState<string>("");
  const [currentStep, setCurrentStep] = useState(0);
  const totalSteps = 4;
  const [setupError, setSetupError] = useState<string | null>(null);
  const [retryCount, setRetryCount] = useState(0);

  const terminalRef = useRef<TerminalRef | null>(null);

  // ---- refs (survive re-renders, never trigger effects) ----
  // idle -> running -> done. Guards the setup effect so templateData
  // identity changes (every Ctrl+S creates a new object) can't start
  // a second concurrent install.
  const setupStatus = useRef<"idle" | "running" | "done">("idle");
  const previewReadyRef = useRef(false);
  const prevResetKey = useRef<boolean | number>(forceResetup);
  const startProcessRef = useRef<WebContainerProcess | null>(null);
  const serverReadyWaiterRef = useRef<{
    resolve: () => void;
    reject: (error: Error) => void;
  } | null>(null);
  // Terminal mounts lazily (dynamic import); buffer early logs.
  const mounted = useRef(true);
  const installer = useRef<WebContainerProcess | null>(null);
  const pendingLogs = useRef<string[]>([]);

  const log = useCallback((data: string) => {
    const term = terminalRef.current as { writeToTerminal?: (d: string) => void } | null;
    if (term?.writeToTerminal) {
      term.writeToTerminal(data);
    } else {
      pendingLogs.current.push(data);
    }
  }, []);

  // Flush buffered logs once the terminal is ready (runs every render).
  useEffect(() => {
    const term = terminalRef.current as { writeToTerminal?: (d: string) => void } | null;
    if (term?.writeToTerminal && pendingLogs.current.length > 0) {
      const queued = pendingLogs.current.splice(0);
      queued.forEach((line) => term.writeToTerminal!(line));
    }
  });

  // Kill the dev server when the preview unmounts (e.g. user hides the
  // preview panel). Otherwise the orphaned server keeps its port and the
  // next mount spawns a second server that fails with EADDRINUSE.
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      installer.current?.kill();
      try {
        void startProcessRef.current?.kill?.();
      } catch {
        /* process may already be dead */
      }
      startProcessRef.current = null;
    };
  }, []);

  // Single server-ready listener per instance. Previously a new listener
  // was added on every setup run and never removed.
  useEffect(() => {
    if (!instance) return;
    const off = instance.on("server-ready", (port: number, url: string) => {
      log(`\r\n🌐 Server ready at ${url} (port ${port})\r\n`);
      previewReadyRef.current = true;
      setPreviewUrl(url);
      setCurrentStep(4);
      setupStatus.current = "done";
      serverReadyWaiterRef.current?.resolve();
      serverReadyWaiterRef.current = null;
    });
    return () => {
      off?.();
    };
  }, [instance, log]);

  // Starts (or restarts) the dev server without remounting or reinstalling.
  // Used by the initial setup and by `restartDevServer` — plain `node`
  // servers (e.g. Express `node index.js`) don't watch files, so they must
  // be bounced to pick up edits, while HMR servers reload on file write.
  const bootDevServer = useCallback(async () => {
    if (!instance) {
      throw new Error("WebContainer instance is not initialized");
    }
    try {
      await startProcessRef.current?.kill?.();
    } catch {
      /* process may already be dead */
    }
    startProcessRef.current = null;
    previewReadyRef.current = false;
    setPreviewUrl("");

    // Prefer `dev` for HMR, else `start`, else `serve`
    // (e.g. the Vue starter only defines `serve`).
    let scriptToRun = "start";
    try {
      const pkgRaw = await instance.fs.readFile("package.json", "utf8");
      const scripts = (JSON.parse(pkgRaw as string)?.scripts || {}) as Record<string, string>;
      if (typeof scripts.dev === "string") scriptToRun = "dev";
      else if (typeof scripts.start === "string") scriptToRun = "start";
      else if (typeof scripts.serve === "string") scriptToRun = "serve";
    } catch {
      /* fall back to start */
    }

    log(`🚀 Starting development server (npm run ${scriptToRun})...\r\n`);
    const serverReady = new Promise<void>((resolve, reject) => {
      serverReadyWaiterRef.current = { resolve, reject };
    });
    const startProcess = await instance.spawn("npm", ["run", scriptToRun]);
    if (!mounted.current) { startProcess.kill(); return }
    startProcessRef.current = startProcess;

    startProcess.output
      .pipeTo(
        new WritableStream({
          write(data) {
            log(data);
          },
        })
      )
      .catch((e) => console.error("start pipe error", e));

    // A dev server is expected to stay alive. Wait for WebContainer's
    // server-ready event rather than waiting for the process to exit.
    let timeoutId: ReturnType<typeof setTimeout> | undefined;
    let serverBecameReady = false;
    try {
      await Promise.race([
        serverReady,
        startProcess.exit.then((exitCode) => {
          throw new Error(
            `"npm run ${scriptToRun}" exited with code ${exitCode} before the server became ready. Check the terminal output above.`
          );
        }),
        new Promise<never>((_, reject) => {
          timeoutId = setTimeout(
            () => reject(new Error(`Development server did not become ready within ${SERVER_READY_TIMEOUT_MS / 1000} seconds.`)),
            SERVER_READY_TIMEOUT_MS
          );
        }),
      ]);
      serverBecameReady = true;
    } finally {
      if (timeoutId) clearTimeout(timeoutId);
      if (serverReadyWaiterRef.current) {
        serverReadyWaiterRef.current = null;
      }
      if (!serverBecameReady) {
        try {
          await startProcess.kill?.();
        } catch {
          /* process may already be dead */
        }
        startProcessRef.current = null;
      }
    }
  }, [instance, log]);

  useImperativeHandle(ref, () => ({
    restartDevServer: async () => {
      // Never interrupt the initial setup (mount/install in flight) — its
      // own start step will pick up the synced files.
      if (setupStatus.current === "running") return;
      setSetupError(null);
      try {
        if (mounted.current) await bootDevServer();
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        console.error("Error restarting dev server:", err);
        log(`❌ Error: ${message}\r\n`);
        setSetupError(message);
        throw err;
      }
    },
  }), [bootDevServer, log]);

  useEffect(() => {
    async function setupContainer() {
      if (!instance || !templateData) return;
      if (setupStatus.current === "running") return;

      // Manual reset (or retry): kill the old dev server and start over.
      if (setupStatus.current === "done") {
        if (prevResetKey.current === forceResetup) return;
        prevResetKey.current = forceResetup;
        try {
          await startProcessRef.current?.kill?.();
        } catch {
          /* process may already be dead */
        }
        startProcessRef.current = null;
        setupStatus.current = "idle";
        setPreviewUrl("");
        previewReadyRef.current = false;
        setCurrentStep(0);
        setSetupError(null);
      }
      prevResetKey.current = forceResetup;

      setupStatus.current = "running";
      setSetupError(null);

      try {
        // Step 1 — transform
        setCurrentStep(1);
        log("🔄 Transforming template data...\r\n");
        const files = transformToWebContainerFormat(templateData);
        if (!files["package.json"]) {
          throw new Error(
            'No package.json at the template root after transform — refusing to run "npm install" in an empty directory.'
          );
        }

        // Step 2 — mount (mount overlays, so re-running is safe)
        setCurrentStep(2);
        log("📁 Mounting files to WebContainer...\r\n");
        await instance.mount(files);
        log("✅ Files mounted successfully\r\n");

        // Step 3 — install (skip when node_modules already exists,
        // e.g. after "Reset Preview" or a remount)
        setCurrentStep(3);
        const fingerprint = JSON.stringify([files["package.json"], files["package-lock.json"]]);
        const skipInstall = installedManifests.get(instance) === fingerprint;

        if (skipInstall) {
          log("📦 Dependencies already installed — skipping install\r\n");
        } else {
          // Prefer `npm ci` when a lockfile was mounted: it installs the
          // exact pinned tree without dependency resolution, which is far
          // faster inside a WebContainer. Without a lockfile, `npm install`
          // must resolve everything from the registry and looks stuck for
          // minutes on heavy starters (react-scripts, next, angular).
          const hasLockfile = Boolean(files["package-lock.json"]);
          const installArgs = hasLockfile
            ? ["ci", "--no-audit", "--no-fund"]
            : ["install", "--no-audit", "--no-fund"];
          log(
            `📦 Installing dependencies with \`npm ${installArgs[0]}\` (first run can take a few minutes)...\r\n`
          );

          const installProcess = await instance.spawn("npm", installArgs);

          if (!mounted.current) { installProcess.kill(); return }
          installer.current = installProcess;
          let installTimer: ReturnType<typeof setTimeout> | undefined;
          installProcess.output
            .pipeTo(
              new WritableStream({
                write(data) {
                  log(data);
                },
              })
            )
            .catch((e) => console.error("install pipe error", e));

          let installExitCode: number;
          try {
            installExitCode = await Promise.race([
              installProcess.exit,
              new Promise<never>((_, reject) =>
                installTimer = setTimeout(
                  () => reject(new Error("npm install timed out after 8 minutes")),
                  INSTALL_TIMEOUT_MS
                )
              ),
            ]);
          } catch (timeoutErr) {
            // The timeout alone isn't enough: the hung `npm` process keeps
            // running and holds the npm lock, so a retry would hang again.
            // Kill it before surfacing the error.
            try {
              await installProcess.kill?.();
            } catch {
              /* process may already be dead */
            }
            throw timeoutErr;
          } finally { clearTimeout(installTimer); installer.current = null }

          if (installExitCode !== 0) {
            throw new Error(
              `Failed to install dependencies. Exit code: ${installExitCode}. Check the terminal output above for the failing package.`
            );
          }
          installedManifests.set(instance, fingerprint);
          log("✅ Dependencies installed successfully\r\n");
        }

        // Step 4 — start dev server (prefer `dev` for HMR, else `start`,
        // else `serve` — e.g. the Vue starter only defines `serve`).
        setCurrentStep(4);
        if (mounted.current) await bootDevServer();
      } catch (err) {
        console.error("Error setting up container:", err);
        const message = err instanceof Error ? err.message : String(err);
        log(`❌ Error: ${message}\r\n`);
        setSetupError(message);
        setupStatus.current = "idle";
        setCurrentStep(0);
      }
    }

    setupContainer();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [instance, templateData, forceResetup, retryCount]);

  if (isLoading) {
    return (
      <div className="h-full flex items-center justify-center">
        <div className="text-center space-y-4 max-w-md p-6 rounded-lg bg-gray-50 dark:bg-gray-900">
          <Loader2 className="h-10 w-10 animate-spin text-primary mx-auto" />
          <h3 className="text-lg font-medium">Initializing WebContainer</h3>
          <p className="text-sm text-gray-500 dark:text-gray-400">
            Setting up the environment for your project...
          </p>
        </div>
      </div>
    );
  }

  if (error || setupError) {
    return (
      <div className="h-full w-full flex flex-col">
        <div className="flex-1 flex items-center justify-center p-4">
          <div className="bg-red-50 dark:bg-red-900/20 text-red-600 dark:text-red-400 p-6 rounded-lg max-w-md w-full">
            <div className="flex items-center gap-2 mb-3">
              <XCircle className="h-5 w-5" />
              <h3 className="font-semibold">Preview failed</h3>
            </div>
            <p className="text-sm break-words">{error || setupError}</p>
            {setupError && (
              <Button
                size="sm"
                variant="outline"
                className="mt-4"
                onClick={() => {
                  setupStatus.current = "idle";
                  setSetupError(null);
                  setPreviewUrl("");
                  previewReadyRef.current = false;
                  setRetryCount((c) => c + 1);
                }}
              >
                <RotateCcw className="h-3 w-3 mr-2" /> Retry setup
              </Button>
            )}
          </div>
        </div>
        {/* Keep the terminal mounted so the failure logs stay visible */}
        <div className="h-64 border-t p-4">
          <TerminalComponent
            ref={terminalRef}
            webContainerInstance={instance}
            theme="dark"
            className="h-full"
          />
        </div>
      </div>
    );
  }
  const getStepIcon = (stepIndex: number) => {
    if (stepIndex < currentStep || previewUrl) {
      return <CheckCircle className="h-5 w-5 text-green-500" />;
    } else if (stepIndex === currentStep) {
      return <Loader2 className="h-5 w-5 animate-spin text-blue-500" />;
    } else {
      return <div className="h-5 w-5 rounded-full border-2 border-gray-300" />;
    }
  };

  const getStepText = (stepIndex: number, label: string) => {
    const isActive = stepIndex === currentStep && !previewUrl;
    const isComplete = stepIndex < currentStep || !!previewUrl;

    return (
      <span
        className={`text-sm font-medium ${
          isComplete
            ? "text-green-600"
            : isActive
            ? "text-blue-600"
            : "text-gray-500"
        }`}
      >
        {label}
      </span>
    );
  };

  return (
    <div className="h-full w-full flex flex-col">
      {!previewUrl ? (
        <div className="w-full max-w-md p-6 m-5 rounded-lg bg-white dark:bg-zinc-800 shadow-sm mx-auto">
          <Progress
            value={(currentStep / totalSteps) * 100}
            className="h-2 mb-6"
          />

          <div className="space-y-4 mb-2">
            <div className="flex items-center gap-3">
              {getStepIcon(1)}
              {getStepText(1, "Transforming template data")}
            </div>
            <div className="flex items-center gap-3">
              {getStepIcon(2)}
              {getStepText(2, "Mounting files")}
            </div>
            <div className="flex items-center gap-3">
              {getStepIcon(3)}
              {getStepText(3, "Installing dependencies")}
            </div>
            <div className="flex items-center gap-3">
              {getStepIcon(4)}
              {getStepText(4, "Starting development server")}
            </div>
          </div>
          <p className="text-xs text-muted-foreground mt-4">
            First install can take a few minutes for large templates. Watch the
            terminal below for live progress.
          </p>
        </div>
      ) : (
        <div className="flex-1 min-h-0">
          <iframe
            src={previewUrl}
            className="w-full h-full border-none"
            title="WebContainer Preview"
            allow="cross-origin-isolated"
          />
        </div>
      )}

      {/* Single terminal instance — stays mounted so setup logs survive
          the switch from progress view to iframe preview. */}
      <div className={previewUrl ? "h-64 border-t" : "flex-1 min-h-0 p-4"}>
        <TerminalComponent
          ref={terminalRef}
          webContainerInstance={instance}
          theme="dark"
          className="h-full"
        />
      </div>
    </div>
  );
});

export default WebContainerPreview;
