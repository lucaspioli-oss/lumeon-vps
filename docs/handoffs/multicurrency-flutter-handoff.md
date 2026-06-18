# Handoff — Multi-moeda (Flutter) · Lumeon Finanças

**Data:** 18 jun 2026 · **Origem:** backend web (Next.js) · **Destino:** app Flutter
**Status backend:** itens 1–5 implementados e testados (22/22). DDL aplicada no DB de prod. ⚠️ **código aguarda deploy via `build.sh`** — ver "Pendências" no fim.

---

## 1. Modelo conceitual (ler primeiro)

**Moeda = unidade de conta. SEM câmbio.**
O usuário escolhe **uma** moeda em que opera. Todos os valores ficam nela, como números crus — **nunca há conversão de taxa**. Trocar de moeda **não converte** nada: `1000` em BRL vira `1000` exibido como USD. Isso é intencional. O app **não** deve aplicar/ exibir taxas de câmbio.

O campo `currency` por registro (transação/meta/conta) é **metadado de auditoria** carimbado pelo servidor — serve pra segregar dados Pluggy (sempre BRL) do manual. O cliente **não** decide a moeda do registro.

---

## 2. Contrato de dados — `Settings`

Dois campos novos no model `Settings`:

| Campo | Tipo | Default | Significado |
|---|---|---|---|
| `currency` | `string` | `"BRL"` | Moeda de conta do usuário (ISO-4217). Uma das 11 suportadas. |
| `currencyChosen` | `bool` | `false` | Se o usuário **já escolheu** a moeda alguma vez. **Gatilho do seletor one-time.** |

**Usuários existentes** ficam `currency="BRL"` + `currencyChosen=false` → **todos verão o seletor uma vez** no client.

---

## 3. Endpoints

### GET `/api/settings`
Retorna a row inteira de Settings → **já inclui `currency` e `currencyChosen`** (sem mudança de chamada). É só ler os dois campos novos da resposta.

### PUT `/api/settings`
Allowlist campo-a-campo. Para multi-moeda, envie:

```json
{ "currency": "USD", "currencyChosen": true }
```

Regras do servidor:

| Situação | Resposta |
|---|---|
| `currency` fora do conjunto suportado | **400** `{ "error": "Moeda inválida. Use uma das suportadas." }` |
| `currency` válida | grava `currency`; se for `!= BRL`, **força `openFinanceEnabled=false`** |
| `openFinanceEnabled=true` com moeda `!= BRL` | **409** `{ "error": "Open Finance (Pluggy) só está disponível na moeda BRL." }` |
| ok | 200 com a row atualizada |

> Pode enviar `currency` e `currencyChosen` juntos ou separados (allowlist). Recomendado mandar os dois juntos no momento da escolha.

---

## 4. Conjunto suportado + formatação (espelhar exatamente)

**11 moedas** (fonte única no backend: `src/lib/finance/currency.ts`). Use o ISO code como valor; o `locale` é como o web/xlsx formatam — **espelhe com o pacote `intl` do Flutter** (`NumberFormat.currency(locale: ..., name: ISO)`), pra bater 1:1 com web e relatório xlsx.

| ISO | Locale (web) | Exemplo (1234.5) | Nome (sugestão UI pt-BR) |
|---|---|---|---|
| `BRL` | pt-BR | `R$ 1.234,50` | Real brasileiro |
| `USD` | en-US | `$1,234.50` | Dólar americano |
| `EUR` | de-DE | `1.234,50 €` | Euro |
| `GBP` | en-GB | `£1,234.50` | Libra esterlina |
| `CAD` | en-CA | `$1,234.50` | Dólar canadense |
| `AUD` | en-AU | `$1,234.50` | Dólar australiano |
| `MXN` | es-MX | `$1,234.50` | Peso mexicano |
| `ARS` | es-AR | `$ 1.234,50` | Peso argentino |
| `COP` | es-CO | `$ 1.234,50` | Peso colombiano |
| `CLP` | es-CL | `$1.234,50` | Peso chileno |
| `PEN` | es-PE | `S/ 1.234,50` | Sol peruano |

⚠️ **Vários símbolos colidem** (`$` = USD/CAD/AUD/MXN/ARS/COP). **Sempre mostre o código ISO** ao lado no seletor e onde a moeda for ambígua, pra não confundir o usuário.

> Comportamento defensivo do backend: moeda inválida cai pra BRL na formatação. No app, valide contra a lista antes de enviar.

---

## 5. O que o Flutter precisa construir

1. **Seletor one-time (obrigatório).**
   - Gatilho: `Settings.currencyChosen == false`.
   - Mostrar logo no fluxo de finanças (ou onboarding financeiro). Lista das 11 moedas (ISO + nome + símbolo de exemplo).
   - Ao confirmar: `PUT /api/settings { currency, currencyChosen: true }`.
   - Default destacado = **BRL**.

2. **Formatação global de valores** na moeda de `Settings.currency` (substituir qualquer `R$` hardcoded). Use `NumberFormat.currency(locale, name: ISO)` com o mapa acima.
   - Recomendação: formatar **por registro** usando o `currency` do próprio item quando presente, com fallback pra `Settings.currency`. Assim, se um usuário trocou de moeda no meio do caminho, registros antigos continuam exibidos na moeda em que nasceram. Para usuários "puros" (nunca trocaram), tudo bate com `Settings.currency`.

3. **NÃO enviar `currency`** nos bodies de criação de transação/meta/conta. O servidor **ignora** o que vier e carimba a partir de `Settings.currency`. (Os schemas ainda aceitam o campo como opcional pra não quebrar versões antigas, mas o valor é descartado.)

4. **Gate de Open Finance / Pluggy na UI:**
   - Se `Settings.currency != "BRL"`: **esconder/desabilitar** o toggle "Conectar banco (Open Finance)" e explicar (“disponível só em BRL”).
   - Tratar **409** ao tentar habilitar (mensagem do backend já vem pronta).
   - Lembrar: trocar pra moeda `!= BRL` **auto-desliga** `openFinanceEnabled` no servidor — refletir isso no estado local após o PUT.

5. **(Decisão de produto) Trocar de moeda depois.** O backend permite `PUT currency` a qualquer momento. Como **não há conversão**, se vocês permitirem troca pós-escolha, mostrar aviso claro: *“valores existentes não são convertidos, apenas reinterpretados na nova moeda”*. Sugestão: permitir trocar, mas com confirmação. Alinhar conosco se preferirem travar após a 1ª escolha.

---

## 6. Casos de borda / o que NÃO assumir

- **Não** existe taxa de câmbio em lugar nenhum. Não exibir “equivalente em BRL”.
- **Não** confiar no `currency` do body — é server-stamped.
- Usuário BRL antigo: `currencyChosen=false` → seletor aparece **uma vez**; se ele escolher BRL de novo, só vira `currencyChosen=true` e nada muda.
- Summary financeiro (`/api/finance/summary`): para moeda `!= BRL`, o servidor **não** soma transações Pluggy (gate). Para BRL, comportamento atual inalterado.
- Export xlsx já sai formatado na moeda do usuário (linha "Moeda" no cabeçalho).

---

## 7. Itens fora deste handoff (não dependem do Flutter agora)

- **Item 6 (web UI)** e **Item 7 (IA/notificações)** ainda não foram feitos no backend — não bloqueiam o app.

---

## 8. Pendências / coordenação

- ⚠️ **Deploy:** a DDL (`currency`, `currencyChosen`) já está no DB de prod, mas o **código** dos endpoints (validação/gate/carimbo) sobe via `build.sh` (blue/green). **O Flutter pode começar a integrar** contra `GET /api/settings` (campos já existem no DB e saem na resposta assim que o deploy subir). Combinar a janela de deploy com @devops antes de soltar a feature no app.
- Pontos a alinhar entre web e app: (a) permitir ou não troca de moeda pós-escolha; (b) texto/UX do aviso “sem conversão”; (c) onde encaixar o seletor one-time (onboarding vs. primeira entrada em Finanças).

---

### TL;DR Flutter
1. Ler `currency` + `currencyChosen` do `GET /api/settings`.
2. Se `currencyChosen==false` → mostrar seletor das 11 moedas → `PUT { currency, currencyChosen:true }`.
3. Formatar tudo via `intl` com o mapa locale/ISO acima (mostrar ISO p/ desambiguar `$`).
4. Não mandar `currency` em creates (server carimba).
5. Esconder Open Finance se moeda != BRL; tratar 409; refletir auto-desligamento.
6. Sem câmbio — nunca converter valores.
