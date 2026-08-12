# Hub de Mensagens — Handoff Backend → Flutter

**Endpoint real para trocar o mock.** Chat estilo ChatGPT/Gemini do app. Liga a Fase 7.
O contrato abaixo é o que o backend **realmente** expõe — bate 1:1 com o que o Flutter
(Fases 1–6) já codou.

> Não confundir com `/api/messages/conversations|unread|reactions` (chat de comunidade).
> Este é o **`POST /api/messages`** (raiz).

---

## Endpoint

```
POST https://lumeonapp.com/api/messages
```

- **Auth:** cookie de sessão NextAuth (o `dio` já manda). Mesmo gating da voz: exige
  plano **ativo/trial**.
- **Histórico:** o **servidor é a fonte da verdade**. O cliente manda **só o turno novo**;
  o servidor prepende o histórico do canal `messages` (conversa **isolada** — não herda
  voz/WhatsApp). Não envie histórico no request.

---

## Request

Dois modos. Sempre os mesmos campos lógicos (`locale`, `voice?`, `reset?`).

### 1) Texto → `application/json`
```json
{ "text": "cria uma tarefa de comprar pão amanhã", "locale": "pt", "voice": null, "reset": false }
```

### 2) Áudio (aperte-pra-falar) → `multipart/form-data`
```
audio:  <arquivo de áudio>     (m4a/aac/wav/etc — máx 10 MB)
locale: pt | en | es
voice:  nova                   (opcional)
reset:  true | false           (opcional, como string no form)
```

### Campos
| Campo    | Tipo            | Obrigatório | Descrição |
|----------|-----------------|-------------|-----------|
| `text`   | string          | sim (JSON)  | Só o turno novo do usuário. |
| `audio`  | file            | sim (multipart) | Áudio do push-to-talk. Máx 10 MB. |
| `locale` | `pt`\|`en`\|`es`| não (def `pt`) | Idioma do Whisper + idioma da resposta + normalização TTS. Aceita `pt-BR`/`en-US` (normaliza p/ 2 letras). |
| `voice`  | string          | não         | **Ausente → sem TTS (resposta JSON).** `"nova"` → **combined mode** (áudio no corpo). |
| `reset`  | bool            | não         | `true` → limpa o histórico server-side do canal `messages` (**nova conversa**) **antes** de processar o turno. |

---

## Response

### A) Sem `voice` → **JSON** (`200`)
```json
{
  "ok": true,
  "transcription": "cria uma tarefa de comprar pão amanhã",
  "displayText": "Tarefa \"comprar pão\" criada para 2026-06-24! 📝",
  "spokenResponse": "Tarefa comprar pão criada para vinte e quatro de junho!",
  "actions": [
    { "type": "task", "title": "comprar pão", "priority": "medium", "date": "2026-06-24", "time": null }
  ],
  "action": { "type": "task", "title": "comprar pão", "priority": "medium", "date": "2026-06-24", "time": null },
  "meta": { "model": "gpt-4.1", "promptTokens": 1234, "completionTokens": 56 }
}
```

| Campo            | Uso no app |
|------------------|------------|
| `displayText`    | **Markdown rico para a bolha do chat.** É o que aparece na conversa. |
| `spokenResponse` | Texto curto/normalizado (TTS). Útil se for falar o texto. |
| `actions[]`      | **Mesmo formato da voz.** O cliente executa via `VoiceActionDispatcher`. O backend só extrai. |
| `action`         | = `actions[0]` (retrocompat). |
| `transcription`  | Texto do usuário (no áudio, o resultado do Whisper). |
| `meta`           | `{ model, promptTokens, completionTokens }`. |

**Ação de refeição** carrega os macros direto na action (quando o alimento é identificável):
```json
{ "type": "meal", "mealType": "lunch", "description": "arroz, feijão e frango grelhado",
  "quality": "ok", "caloriesKcal": 620, "proteinG": 42, "carbsG": 75, "fatG": 14,
  "items": [ { "name": "arroz", "portion": "1 concha", "caloriesKcal": 200, "proteinG": 4, "carbsG": 44, "fatG": 0.5 } ] }
```
→ é o que destrava o card de macros e a edição inline.

**Áudio sem fala reconhecida:**
```json
{ "ok": true, "transcription": "", "displayText": "", "spokenResponse": "",
  "actions": [], "action": { "type": "unknown", "text": "" },
  "meta": { "model": "gpt-4.1", "promptTokens": 0, "completionTokens": 0 } }
```

### B) Com `voice` (`"nova"`) → **combined mode** (`200`)
Igual ao combined mode da voz:
- **Corpo** = bytes de áudio. Para `User-Agent` contendo **`Dart`** → **MP3**
  (`Content-Type: audio/mpeg`). (Cliente web receberia PCM — não se aplica ao Flutter.)
- **Header `X-Voice-Meta`** = `base64(utf-8(JSON))`, **inclui o `displayText`**:
  ```json
  { "ok": true, "transcription": "...", "displayText": "...", "spokenResponse": "...",
    "actions": [ ... ], "action": { ... },
    "meta": { "model": "gpt-4.1", "promptTokens": 0, "completionTokens": 0 } }
  ```
- **Header `X-Voice-Timing`** = `base64(JSON)` `{ contextMs, llmMs, ttsMs, totalMs, promptTokens, completionTokens }`.
- `Access-Control-Expose-Headers: X-Voice-Meta, X-Voice-Timing`.

**Decodificar (Dart):**
```dart
final metaB64 = response.headers.value('x-voice-meta');
final meta = jsonDecode(utf8.decode(base64.decode(metaB64!)));
final displayText = meta['displayText'];
final actions = meta['actions'];
// response.data (bytes) = MP3 → tocar
```

---

## Erros

| HTTP | Corpo | Quando |
|------|-------|--------|
| 400  | `{ "error": "No text provided" }` / `"No audio provided"` / `"Audio too large"` | Request malformado / áudio > 10 MB. |
| 401  | `{ "error": "Unauthorized" }` | Sem sessão. |
| 403  | `{ "error": "...", "code": "PLAN_INACTIVE" }` | Plano inativo → mandar p/ `/paywall`. |
| 429  | `{ "error": "...", "retryAfterMs": N }` | Anti-spam (> ~15/min). Backoff e reenviar. |
| 429  | `{ "error": "...", "limitReached": true }` | Teto **diário** (~100/dia). Mostrar aviso e bloquear envio. |
| 429  | `{ "error": "Serviço temporariamente sobrecarregado..." }` | OpenAI sobrecarregado → tentar de novo. |
| 500  | `{ "error": "Failed to process message" }` | Erro inesperado. |

> Rate limit do chat ≠ voz. **Não** é o teto de 15/dia da voz. É anti-spam por minuto +
> teto diário folgado (~100/dia, durável).

---

## i18n
`locale` controla: idioma do **Whisper**, idioma das **respostas/`displayText`** e a
**normalização do TTS**. Mande o locale do usuário (`pt`/`en`/`es`). Default `pt`.

---

## Checklist E2E (Fase 7)
- [ ] **Tarefa por texto** → bolha com `displayText`, action `task` executada.
- [ ] **Refeição** → action `meal` com `caloriesKcal/proteinG/carbsG/fatG/items`; card de
      macros e **edição inline** funcionando.
- [ ] **Voz (push-to-talk)** → multipart com `voice:"nova"` + `UA Dart` → MP3 toca +
      `X-Voice-Meta.displayText` na bolha.
- [ ] **Reset** → `reset:true` zera o contexto (próximo turno não lembra do anterior).
- [ ] **i18n** → mesma mensagem em `pt`/`en`/`es` responde no idioma certo.

---

## Notas de integração
- Mande **apenas o turno novo** — o backend cuida do histórico do canal.
- Para "nova conversa" use `reset:true` (não precisa de endpoint separado).
- Para o combined mode, **sempre** mande `User-Agent` com `Dart` (o `dio` já manda) para
  receber **MP3**.
- `voice` só quando o usuário quiser ouvir a resposta; chat de texto puro = sem `voice`.
