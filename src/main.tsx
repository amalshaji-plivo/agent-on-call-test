import React, { Component, useEffect, useMemo, useRef, useState } from "react";
import type { ErrorInfo, FormEvent, ReactNode } from "react";
import { createRoot } from "react-dom/client";
import "./style.css";

declare global {
  interface Window {
    ReplayTriage?: {
      init(options: {
        appId: string;
        environment: string;
        release?: string;
        userHash?: string;
        tenantHash?: string;
        featureFlags?: Record<string, unknown>;
        backendBaseUrl?: string;
        captureMode?: "extension" | "standalone" | "both";
        requireUserConfirmation?: boolean;
      }): {
        reportError(error: unknown, context?: Record<string, unknown>): void;
        markCrash(reason: string, context?: Record<string, unknown>): void;
        setMetadata(metadata: Record<string, unknown>): void;
        stop(): void;
      };
    };
  }
}

type ReplayTriageClient = ReturnType<NonNullable<typeof window.ReplayTriage>["init"]>;
type SdkStatus = "loading" | "connected" | "missing" | "failed";
type Tab = "crashing" | "activity";

const replayTriageBaseUrl = import.meta.env.VITE_REPLAY_TRIAGE_BASE_URL ?? "http://localhost:8790";
const STORAGE_KEY = "replay-triage-demo-user";

function App(): React.ReactElement {
  const [user, setUser] = useState<string | null>(() => {
    if (typeof window === "undefined") return null;
    return window.localStorage.getItem(STORAGE_KEY);
  });
  const [sdkStatus, setSdkStatus] = useState<SdkStatus>("loading");
  const clientRef = useRef<ReplayTriageClient | undefined>(undefined);
  const release = useMemo(() => `demo-${new Date().toISOString().slice(0, 10)}`, []);

  useEffect(() => {
    const script = document.createElement("script");
    script.src = `${replayTriageBaseUrl}/sdk/replay-triage.global.js`;
    script.async = true;
    script.onload = () => {
      clientRef.current = window.ReplayTriage?.init({
        appId: "react-crashy-ui",
        environment: "local",
        release,
        userHash: window.localStorage.getItem(STORAGE_KEY) ?? "anonymous",
        tenantHash: "demo-tenant-hash",
        featureFlags: { randomCrashDemo: false, loginDemo: true },
        backendBaseUrl: replayTriageBaseUrl,
        captureMode: "standalone",
        requireUserConfirmation: false
      });
      setSdkStatus(window.ReplayTriage ? "connected" : "missing");
    };
    script.onerror = () => setSdkStatus("failed");
    document.head.appendChild(script);
    return () => {
      clientRef.current?.stop();
      script.remove();
    };
  }, [release]);

  useEffect(() => {
    if (!user) return;
    clientRef.current?.setMetadata({ userHash: user });
  }, [user]);

  const handleLogin = (username: string) => {
    window.localStorage.setItem(STORAGE_KEY, username);
    setUser(username);
  };

  const handleLogout = () => {
    window.localStorage.removeItem(STORAGE_KEY);
    setUser(null);
  };

  if (!user) {
    return <LoginScreen onLogin={handleLogin} sdkStatus={sdkStatus} />;
  }
  return (
    <ProtectedApp
      user={user}
      sdkStatus={sdkStatus}
      onLogout={handleLogout}
      clientRef={clientRef}
    />
  );
}

function LoginScreen({
  onLogin,
  sdkStatus
}: {
  onLogin: (username: string) => void;
  sdkStatus: SdkStatus;
}): React.ReactElement {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (username === "test" && password === "test") {
      setError("");
      onLogin(username);
      return;
    }
    setError("Invalid credentials — try test / test.");
  };

  return (
    <main className="login">
      <form className="login-card" onSubmit={handleSubmit}>
        <p className="eyebrow">Agent On-Call Demo</p>
        <h1>Sign in</h1>
        <p className="copy">Use <code>test</code> / <code>test</code> to enter the protected demo workspace.</p>
        <label>
          <span>Username</span>
          <input
            value={username}
            onChange={(event) => setUsername(event.target.value)}
            autoFocus
            autoComplete="username"
            data-replay-triage-mask
          />
        </label>
        <label>
          <span>Password</span>
          <input
            type="password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            autoComplete="current-password"
            data-replay-triage-mask
          />
        </label>
        {error && <p className="error">{error}</p>}
        <button type="submit">Sign in</button>
        <p className="sdk-line">
          SDK: <span className={`sdk-${sdkStatus}`}>{sdkStatus}</span>
        </p>
      </form>
    </main>
  );
}

function ProtectedApp({
  user,
  sdkStatus,
  onLogout,
  clientRef
}: {
  user: string;
  sdkStatus: SdkStatus;
  onLogout: () => void;
  clientRef: React.MutableRefObject<ReplayTriageClient | undefined>;
}): React.ReactElement {
  const [tab, setTab] = useState<Tab | null>(null);
  const [events, setEvents] = useState<string[]>([]);

  const addEvent = (message: string) => {
    setEvents((current) => [`${new Date().toLocaleTimeString()} ${message}`, ...current].slice(0, 20));
  };

  return (
    <main className="workspace">
      <header className="topbar">
        <div className="col">
          <p className="eyebrow">Agent On-Call Demo</p>
          <h1>Workspace</h1>
        </div>
        <div className="topbar-right">
          <div className="status-pill">
            <span className="status-label">SDK</span>
            <span className={`sdk-${sdkStatus}`}>{sdkStatus}</span>
          </div>
          <div className="status-pill">
            <span className="status-label">Signed in</span>
            <span className="status-value">{user}</span>
          </div>
          <a className="link" href={`${replayTriageBaseUrl}/`} target="_blank" rel="noreferrer">
            Open Agent On-Call ↗
          </a>
          <button className="ghost" type="button" onClick={onLogout}>
            Sign out
          </button>
        </div>
      </header>

      <nav className="tabs">
        <TabButton active={tab === "crashing"} onClick={() => setTab("crashing")}>
          Crashing Page
        </TabButton>
        <TabButton active={tab === "activity"} onClick={() => setTab("activity")}>
          Activity Page
        </TabButton>
      </nav>

      <section className="tab-content">
        {tab === null && <LandingPanel user={user} />}
        {tab === "crashing" && (
          <PageErrorBoundary resetKey={tab}>
            <CrashingPage />
          </PageErrorBoundary>
        )}
        {tab === "activity" && (
          <ActivityPage clientRef={clientRef} events={events} addEvent={addEvent} />
        )}
      </section>
    </main>
  );
}

function TabButton({
  active,
  onClick,
  children
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}): React.ReactElement {
  return (
    <button type="button" onClick={onClick} className={`tab ${active ? "tab-active" : ""}`}>
      {children}
    </button>
  );
}

function LandingPanel({ user }: { user: string }): React.ReactElement {
  return (
    <div className="landing">
      <h2>Welcome, {user}</h2>
      <p>Pick a tab to begin. This page intentionally has no activity.</p>
    </div>
  );
}

function CrashingPage(): React.ReactElement {
  const data = undefined as unknown as { tenant: { name: string } };
  // TypeError: Cannot read properties of undefined (reading 'tenant')
  return <div className="crashing">Tenant: {data.tenant.name}</div>;
}

class PageErrorBoundary extends Component<
  { resetKey: unknown; children: ReactNode },
  { error: Error | null }
> {
  state: { error: Error | null } = { error: null };

  static getDerivedStateFromError(error: Error): { error: Error } {
    return { error };
  }

  componentDidCatch(error: Error, _info: ErrorInfo): void {
    // Re-throw outside React so window.onerror fires and the SDK can capture it.
    window.setTimeout(() => {
      throw error;
    }, 0);
  }

  componentDidUpdate(prevProps: { resetKey: unknown }): void {
    if (prevProps.resetKey !== this.props.resetKey && this.state.error) {
      this.setState({ error: null });
    }
  }

  render(): ReactNode {
    if (this.state.error) {
      return (
        <div className="crashed">
          <h2>Something went wrong</h2>
          <p className="error-message">{this.state.error.message}</p>
          <p className="hint">
            The SDK should have captured this crash and shipped a bundle to Agent On-Call.
          </p>
        </div>
      );
    }
    return this.props.children;
  }
}

function ActivityPage({
  clientRef,
  events,
  addEvent
}: {
  clientRef: React.MutableRefObject<ReplayTriageClient | undefined>;
  events: string[];
  addEvent: (message: string) => void;
}): React.ReactElement {
  const [autoCrash, setAutoCrash] = useState(false);
  const [nextCrashAt, setNextCrashAt] = useState<Date | undefined>();

  useEffect(() => {
    if (!autoCrash) {
      setNextCrashAt(undefined);
      return;
    }
    const delay = 7000 + Math.floor(Math.random() * 9000);
    const crashAt = new Date(Date.now() + delay);
    setNextCrashAt(crashAt);
    const timer = window.setTimeout(() => triggerWindowCrash("random timer"), delay);
    return () => window.clearTimeout(timer);
  }, [autoCrash, events.length]);

  function triggerWindowCrash(source: string): void {
    addEvent(`window error triggered by ${source}`);
    window.setTimeout(() => {
      throw new Error(`Agent On-Call demo crash from ${source}`);
    }, 0);
  }

  function triggerUnhandledRejection(): void {
    addEvent("unhandled rejection triggered");
    void Promise.reject(new Error("Agent On-Call demo unhandled rejection")).catch((error: unknown) => {
      clientRef.current?.reportError(error, { route: window.location.pathname, source: "activity button" });
    });
  }

  function triggerConsoleBurst(): void {
    addEvent("console error burst triggered");
    for (let index = 0; index < 5; index += 1) {
      console.error("Agent On-Call demo console error", {
        index,
        authorization: "Bearer demo-secret-token",
        customerEmail: "customer@example.test"
      });
    }
  }

  function triggerBlankScreen(): void {
    addEvent("blank screen triggered");
    clientRef.current?.markCrash("Demo blank screen requested", { route: window.location.pathname });
    const root = document.getElementById("root");
    if (root) root.innerHTML = "";
  }

  function triggerNetworkError(): void {
    addEvent("failing network request sent");
    void fetch(`/api/demo-fail?token=demo-secret&ts=${Date.now()}`).catch(() => undefined);
  }

  return (
    <div className="activity-page">
      <div className="actions">
        <button onClick={() => setAutoCrash((enabled) => !enabled)}>
          {autoCrash ? "Pause random crash" : "Resume random crash"}
        </button>
        <button onClick={() => triggerWindowCrash("button")}>Throw window error</button>
        <button onClick={triggerUnhandledRejection}>Unhandled rejection</button>
        <button onClick={triggerConsoleBurst}>Console error burst</button>
        <button onClick={triggerNetworkError}>Fail network request</button>
        <button className="danger" onClick={triggerBlankScreen}>
          Blank screen
        </button>
      </div>
      <p className="muted">
        Auto crash: {autoCrash && nextCrashAt ? nextCrashAt.toLocaleTimeString() : "paused"}
      </p>

      <section className="activity-log">
        <h2>Recent demo events</h2>
        {events.length === 0 ? (
          <p className="muted">No events yet. Trigger one above.</p>
        ) : (
          <ol>
            {events.map((event) => (
              <li key={event}>{event}</li>
            ))}
          </ol>
        )}
      </section>
    </div>
  );
}

createRoot(document.getElementById("root")!).render(<App />);
