"use client";

import React from "react";

interface State {
  hasError: boolean;
  message: string;
  stack: string;
  page: string;
}

export class GlobalErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: "", stack: "", page: "" };
  }

  static getDerivedStateFromError(error: Error): Partial<State> {
    return {
      hasError: true,
      message: error?.message ?? String(error),
      stack: error?.stack ?? "",
      page: typeof window !== "undefined" ? window.location.pathname : "",
    };
  }

  componentDidCatch(error: Error) {
    const message = error?.message ?? String(error);
    const stack = error?.stack ?? "";
    const page = typeof window !== "undefined" ? window.location.pathname : "";

    try {
      navigator.sendBeacon(
        "/api/errors/client",
        JSON.stringify({
          message,
          stack,
          page,
          browser: typeof navigator !== "undefined" ? navigator.userAgent.slice(0, 200) : "",
        })
      );
    } catch {
      // silencioso
    }
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#0B0F1A] flex flex-col items-center justify-center p-6 text-center">
          <div className="max-w-md">
            <p className="text-4xl mb-4">⚠️</p>
            <h1 className="text-lg font-bold text-white mb-2">Algo deu errado</h1>
            <p className="text-sm text-zinc-400 mb-6">
              O erro foi registrado automaticamente. Tente recarregar a página.
            </p>
            <button
              onClick={() => window.location.reload()}
              className="px-5 py-2.5 bg-violet-600 hover:bg-violet-500 text-white text-sm font-medium rounded-xl transition-colors"
            >
              Recarregar
            </button>
            {process.env.NODE_ENV === "development" && (
              <pre className="mt-6 text-left text-[10px] text-zinc-600 bg-zinc-900 rounded-xl p-4 overflow-auto max-h-48">
                {this.state.message}{"\n"}{this.state.stack}
              </pre>
            )}
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
