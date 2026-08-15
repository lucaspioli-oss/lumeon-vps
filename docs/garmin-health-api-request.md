# Garmin Health API — pedido de aprovação

A Health API da Garmin **não é self-service**: exige formulário, descrição de caso de
uso e análise humana, com espera de semanas e sem data previsível. Por isso o pedido
é aberto **agora**, em paralelo — a espera roda sozinha enquanto o resto anda.

Quando a aprovação sair, o Garmin entra pelo mesmo trilho de Whoop e Polar: um writer
novo em `src/server/wearables/`, gravando na mesma `DailySignal`. **Zero linha nova de
correlação, zero mudança no coach.** É exatamente para isso que a camada de sinais
existe.

## Onde enviar

<https://developer.garmin.com/gc-developer-program/health-api/> → *Request access*.

A submissão exige conta Garmin e aceite de termos em nome da empresa: **é ação do
Lucas/Tales**, não do agente. O texto abaixo é para colar.

## Dados da empresa

| Campo | Valor |
|---|---|
| Empresa | Vivid Digital Ltda |
| Produto | Lumeon — <https://lumeonapp.com> |
| App iOS | App Store ID 6764142153 |
| Contato | lucas.pioli@gmail.com |
| Telefone | +55 11 98103-3200 |
| Política de privacidade | <https://lumeonapp.com/privacidade> |
| Termos | <https://lumeonapp.com/termos> |

## Descrição do caso de uso (colar no formulário)

> Lumeon is a personal productivity and habit-tracking app (iOS, Android and web) with
> around 40,000 registered users, mostly in Brazil. Users track daily habits, focus
> time, nutrition, hydration and personal finances inside the app.
>
> We want to read Garmin Health data — sleep duration and quality, HRV, resting heart
> rate, body battery and daily activity — to correlate it with the behavioural data the
> user already records in Lumeon. The insight we deliver is the crossing, not the
> physiological metric itself: for example, "on your short-sleep days, habit completion
> tends to drop". Garmin already shows the user their sleep and recovery far better
> than we could; what no other product can show is how those readings line up with the
> user's own habits, focus sessions and discretionary spending, because that data only
> exists inside Lumeon.
>
> Technical details of the integration:
>
> - Data is pulled server-side into a single daily-signal store, one row per user, per
>   day, per metric. No raw physiological stream is stored beyond the daily aggregate.
> - Correlations are computed in deterministic code (Spearman rank correlation, minimum
>   of 21 paired days, Benjamini-Hochberg correction, and a fixed allowlist of
>   hypothesis-driven metric pairs). An LLM only narrates the result that the code has
>   already found and filtered; it never receives the raw series and never infers
>   patterns on its own.
> - Wording shown to the user is strictly performance-oriented. The app never provides
>   diagnosis, never suggests a medical condition, and never recommends a clinical
>   action based on the data. This prohibition is enforced in the system prompt.
> - Users connect through OAuth, can disconnect at any time from inside the app, and
>   disconnecting immediately stops all data collection.
> - We already run the same integration model in production for other wearable brands,
>   with webhook ingestion plus a reconciliation job, and signature validation on every
>   webhook endpoint.

## Escopos que vamos pedir

- Sleep (duração e estágios)
- HRV / stress
- Resting heart rate
- Body Battery
- Daily summaries (passos, calorias, intensidade)
- Activities (treinos)

## Ao ser aprovado — checklist de implementação

1. Criar `src/server/wearables/garmin.ts` no mesmo formato de `whoop.ts`/`polar.ts`:
   coleta → `SignalWrite[]` + `ExternalWorkout[]`.
2. Adicionar `"garmin"` a `WearableProvider`, a `PROVIDERS` e a `SOURCE_PRIORITY`
   (`src/server/wearables/types.ts`, `src/lib/signals/vocabulary.ts`).
3. Criar as 6 rotas em `src/app/api/garmin/*` (cada uma com 2 linhas, apontando para os
   handlers compartilhados) e liberar `callback`/`webhook` no `src/middleware.ts`.
4. Adicionar a marca em `wearable-connect-card.tsx` e as chaves de i18n.
5. `GARMIN_CLIENT_ID` / `GARMIN_CLIENT_SECRET` no `.env` da raiz — **nos dois slots
   antes do switch**.

Nada de `pairs.ts`, `correlate.ts` ou do coach precisa ser tocado.
