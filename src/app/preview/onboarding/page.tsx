"use client";

/**
 * /preview/onboarding — visualização pública do fluxo de onboarding sem auth
 * nem Stripe. Reutiliza o BemVindoPage real mas instala um fetch interceptor
 * que mocka todos os endpoints, e bloqueia a navegação final para /dash.
 *
 * Rota tornada pública em middleware.ts.
 */

import { Suspense, useEffect, useState } from "react";
import dynamic from "next/dynamic";

const BemVindoPage = dynamic(() => import("@/app/bem-vindo/bem-vindo-client"), {
  ssr: false,
});

type FetchInput = Parameters<typeof fetch>[0];
type FetchInit = Parameters<typeof fetch>[1];

const json = (data: unknown, status = 200): Response =>
  new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json" },
  });

const urlOf = (input: FetchInput): string => {
  if (typeof input === "string") return input;
  if (input instanceof URL) return input.toString();
  return input.url;
};

const MOCK_CHARACTERS = [
  {
    id: "char-1",
    name: "Aria",
    previewUrl:
      "https://placehold.co/512x512/8B5CF6/ffffff/png?text=Aria&font=raleway",
  },
  {
    id: "char-2",
    name: "Kai",
    previewUrl:
      "https://placehold.co/512x512/00E5FF/0B0F1A/png?text=Kai&font=raleway",
  },
  {
    id: "char-3",
    name: "Luna",
    previewUrl:
      "https://placehold.co/512x512/FF2E9F/ffffff/png?text=Luna&font=raleway",
  },
  {
    id: "char-4",
    name: "Rex",
    previewUrl:
      "https://placehold.co/512x512/FF4FD8/0B0F1A/png?text=Rex&font=raleway",
  },
];

const MOCK_ROOMS = [
  {
    id: "room-1",
    name: "Estúdio Violeta",
    previewUrl:
      "https://placehold.co/640x360/8B5CF6/ffffff/png?text=Estudio+Violeta&font=raleway",
  },
  {
    id: "room-2",
    name: "Loft Neon",
    previewUrl:
      "https://placehold.co/640x360/00E5FF/0B0F1A/png?text=Loft+Neon&font=raleway",
  },
  {
    id: "room-3",
    name: "Suite Cyber",
    previewUrl:
      "https://placehold.co/640x360/FF2E9F/ffffff/png?text=Suite+Cyber&font=raleway",
  },
  {
    id: "room-4",
    name: "Cápsula Rosa",
    previewUrl:
      "https://placehold.co/640x360/FF4FD8/0B0F1A/png?text=Capsula+Rosa&font=raleway",
  },
];

function installFetchInterceptor() {
  if (typeof window === "undefined") return () => {};
  const original = window.fetch.bind(window);

  const intercept = async (
    input: FetchInput,
    init?: FetchInit,
  ): Promise<Response> => {
    const url = urlOf(input);

    // --- Auth/Stripe: faz o BemVindoPage entrar no branch "logado" e
    // pular o step de account (que exigiria signIn real).
    if (url.includes("/api/stripe/status")) {
      return json({ active: true, status: "active" });
    }
    if (url.includes("/api/profile")) {
      return json({ email: "preview@lumeonapp.com", name: "Visitante" });
    }
    if (url.includes("/api/auth/session")) {
      return json({
        user: {
          id: "preview-user",
          email: "preview@lumeonapp.com",
          name: "Visitante",
        },
        expires: new Date(Date.now() + 86400000).toISOString(),
      });
    }

    // --- WhatsApp / notificações
    if (url.includes("/api/notifications/verify-phone")) {
      return json({ ok: true });
    }
    if (url.includes("/api/notifications/confirm-phone")) {
      return json({ ok: true });
    }

    // --- Shop: personagens e quartos starter
    if (url.includes("/api/onboarding/starters")) {
      return json({ characters: MOCK_CHARACTERS, rooms: MOCK_ROOMS });
    }
    if (url.includes("/api/shop/claim-free-character")) {
      const body = init?.body ? JSON.parse(String(init.body)) : {};
      const c = MOCK_CHARACTERS.find((x) => x.id === body.characterId);
      return json({ character: { name: c?.name ?? "Aria" } });
    }
    if (url.includes("/api/shop/claim-free")) {
      const body = init?.body ? JSON.parse(String(init.body)) : {};
      const r = MOCK_ROOMS.find((x) => x.id === body.templateId);
      return json({ template: { name: r?.name ?? "Estúdio Violeta" } });
    }

    // --- Settings (notificações)
    if (url.includes("/api/settings")) {
      return json({ ok: true });
    }

    // --- Final: salva preferências e dispara navegação para /dash.
    // Disparamos um alert assíncrono para mostrar que o flow terminou.
    if (url.includes("/api/onboarding/preferences")) {
      setTimeout(() => {
        window.alert(
          "🎭 Preview completo!\n\nVocê passou por todo o fluxo de onboarding. " +
            "Em produção, agora você seria redirecionado para /dash.\n\n" +
            "Recarregue a página para reiniciar.",
        );
      }, 100);
      return json({ ok: true });
    }

    // --- Init (só usado se sessionId estiver na URL — não é nosso caso)
    if (url.includes("/api/onboarding/init")) {
      return json({
        userId: "preview-user",
        email: "preview@lumeonapp.com",
        name: "Visitante",
        onboardingCompleted: false,
      });
    }
    if (url.includes("/api/onboarding/setup")) {
      return json({ email: "preview@lumeonapp.com" });
    }

    // --- Analytics: silencia
    if (url.includes("/api/analytics/")) {
      return json({ ok: true });
    }

    // Passa qualquer outra coisa pelo fetch real
    return original(input, init);
  };

  window.fetch = intercept as typeof window.fetch;
  return () => {
    window.fetch = original;
  };
}

function installLocationGuard() {
  if (typeof window === "undefined") return () => {};
  // Tenta interceptar window.location.href para evitar que o handleFinish
  // do BemVindoPage navegue de fato para /dash (que faria redirect para login).
  try {
    const proto = Object.getPrototypeOf(window.location) as Location;
    const originalDescriptor = Object.getOwnPropertyDescriptor(proto, "href");
    if (!originalDescriptor) return () => {};

    Object.defineProperty(window.location, "href", {
      configurable: true,
      set(value: string) {
        if (value.startsWith("/dash") || value.startsWith("/login")) {
          console.warn("[preview] navegação bloqueada para:", value);
          return;
        }
        originalDescriptor.set?.call(window.location, value);
      },
      get() {
        return originalDescriptor.get?.call(window.location);
      },
    });

    return () => {
      try {
        Object.defineProperty(window.location, "href", originalDescriptor);
      } catch {
        // ignore
      }
    };
  } catch {
    // alguns browsers não permitem — não é crítico
    return () => {};
  }
}

export default function PreviewOnboardingPage() {
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const restoreFetch = installFetchInterceptor();
    const restoreLocation = installLocationGuard();
    setReady(true);
    return () => {
      restoreFetch();
      restoreLocation();
    };
  }, []);

  return (
    <>
      <div className="fixed top-0 left-0 right-0 z-[100] bg-gradient-to-r from-yellow-500 to-amber-500 text-black text-xs text-center py-2 font-semibold shadow-lg">
        🎭 MODO PREVIEW — dados não são salvos · acesso público sem login
      </div>
      <div className="pt-8">
        {ready && (
          <Suspense
            fallback={
              <div className="min-h-screen bg-surface-base flex items-center justify-center">
                <div className="w-8 h-8 border-2 border-primary-500 border-t-transparent rounded-full animate-spin" />
              </div>
            }
          >
            <BemVindoPage />
          </Suspense>
        )}
      </div>
    </>
  );
}
