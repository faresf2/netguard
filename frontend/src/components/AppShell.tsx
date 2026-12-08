import type { ReactNode } from "react";

export type Connection = {
  status: "checking" | "ready" | "unavailable" | "offline";
  message?: string;
};

const statusText = {
  checking: "Checking model",
  ready: "Model ready",
  unavailable: "Model unavailable",
  offline: "API offline",
};

export function AppShell({ children, connection }: {
  children: ReactNode;
  connection: Connection;
}) {
  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="brand">
          <img src="/netguard.svg" alt="" width="30" height="30" />
          <span className="brand-name">NetGuard</span>
        </div>
        <span className={`status-pill status-${connection.status}`} role="status">
          <span className="status-dot" />
          {statusText[connection.status]}
        </span>
      </header>
      <main className="app-main">{children}</main>
    </div>
  );
}
