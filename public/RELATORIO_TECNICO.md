# Relatório Técnico Completo — Lumeon

**Data:** 05/03/2026
**Versão:** 1.0.0
**Domínio:** lumeonapp.com
**Servidor:** VPS Ubuntu, porta 3000

---

## 1. Visão Geral do Sistema

O **Lumeon** é uma plataforma gamificada de produtividade e saúde pessoal. Combina rastreamento de hábitos, finanças, nutrição, treinos, calendário e produtividade com um sistema de gamificação completo (XP, coins, levels, streaks, badges, loja de quartos 3D).

**Descrição:** "Gamified habit tracking for a better life"
**Tema visual:** Cyberpunk Controlled — "Luz que organiza o caos"

---

## 2. Stack Tecnológico

### Frontend
| Tecnologia | Versão | Uso |
|-----------|--------|-----|
| Next.js | 16.1.6 | App Router, SSR/CSR |
| React | 19.0.0 | UI framework |
| TypeScript | 5.7.0 | Tipagem estática |
| Tailwind CSS | 3.4.16 | Estilização utility-first |
| @dnd-kit | 6.3.1+ | Drag-and-drop (widgets, hábitos, tarefas) |
| Lucide React | 0.563.0 | Ícones |
| date-fns | 4.1.0 | Manipulação de datas (pt-BR) |
| Zod | 4.3.6 | Validação runtime |

### Backend
| Tecnologia | Versão | Uso |
|-----------|--------|-----|
| Node.js | 22.19.0 | Runtime |
| Prisma | 5.22.0 | ORM |
| PostgreSQL | Supabase-hosted | Banco de dados |
| NextAuth | 5.0.0-beta.30 | Autenticação (JWT + Credentials) |
| bcryptjs | 3.0.3 | Hash de senhas (12 rounds) |

### Integrações Externas
| Serviço | SDK/Versão | Uso |
|---------|-----------|-----|
| OpenAI | 6.18.0 | GPT-4o-mini (classificação, análise), TTS-1 (voz), Whisper-1 (transcrição) |
| Pluggy | 0.83.0 | Open Finance (bancos, cartões, empréstimos) |
| Google Calendar | googleapis 171.4.0 | Sincronização bidirecional de eventos |
| WhatsApp | Baileys 6.7.21 | Notificações, bot conversacional |
| Strava | API REST | Sincronização de atividades cardio |
| RunPod | API GraphQL | GPU rendering (Blender, RTX 4090) |
| Leaflet | 1.9.4 | Mapas (sistema de território) |
| h3-js | 4.4.0 | Hexágonos geoespaciais |
| BabylonJS | 8.52.0 | Visualização 3D (opcional) |

---

## 3. Estrutura do Projeto

### Estatísticas do Codebase
| Métrica | Quantidade |
|---------|-----------|
| Rotas de API | 153 |
| Páginas | 32 |
| Componentes | 172 |
| Arquivos em lib/ | 38 |
| Linhas em lib/ | 12.004 |
| Modelos no banco | 41 |
| Dependências (prod) | 30 |
| Dependências (dev) | 10 |

### Árvore de Diretórios Principal
```
/home/ubuntu/lumeon/
├── prisma/
│   └── schema.prisma          # 1.236 linhas, 41 modelos
├── src/
│   ├── app/                   # App Router (páginas + APIs)
│   │   ├── api/               # 153 rotas de API
│   │   ├── admin/             # Páginas admin (5)
│   │   ├── finance/           # Página de finanças
│   │   ├── meals/             # Página de refeições
│   │   ├── training/          # Página de treinos
│   │   ├── room/              # Página do quarto 3D
│   │   ├── agenda/            # Calendário
│   │   ├── analytics/         # Análises
│   │   ├── profile/           # Perfil do usuário
│   │   ├── settings/          # Configurações
│   │   ├── messages/          # Chat social
│   │   ├── ranking/           # Leaderboard
│   │   ├── social/            # Amigos
│   │   ├── tools/             # Ferramentas
│   │   ├── today-client.tsx   # Dashboard principal (~1.400 linhas)
│   │   └── globals.css        # Variáveis CSS, animações (~800 linhas)
│   ├── components/            # 172 componentes React
│   │   ├── dashboard/         # Widgets do dashboard
│   │   ├── finance/           # Componentes financeiros
│   │   ├── habits/            # Hábitos
│   │   ├── meals/             # Refeições
│   │   ├── room/              # Quarto/Loja
│   │   ├── training/          # Treinos
│   │   ├── social/            # Social
│   │   ├── territory/         # Território
│   │   ├── ui/                # Componentes base
│   │   └── voice/             # Assistente de voz
│   ├── lib/                   # Lógica de negócio (38 arquivos, 12.004 linhas)
│   ├── hooks/                 # Custom hooks (6)
│   ├── contexts/              # Context providers (4)
│   └── types/                 # Definições de tipo
├── assets/
│   ├── blender/               # Pipeline de render 3D
│   │   ├── templates/         # Room templates (.blend)
│   │   ├── library/           # Character .blend files
│   │   ├── scripts/           # Scripts Blender (Python)
│   │   └── animations/        # Scripts de animação
│   └── rooms/                 # Previews e thumbnails para loja
├── public/                    # Assets estáticos
├── tailwind.config.ts         # Configuração Tailwind + cores custom
├── next.config.ts             # Configuração Next.js
├── middleware.ts              # Proteção de rotas
└── package.json               # Dependências
```

---

## 4. Autenticação e Segurança

### NextAuth v5 (Auth.js)
- **Estratégia:** JWT (stateless)
- **Provider:** Credentials (email + senha)
- **Hash:** bcryptjs com 12 salt rounds
- **Sessão:** Token JWT com `user.id` no payload

### Middleware de Rotas (`middleware.ts`)
- **Rotas públicas:** `/welcome`, `/homepage`, `/login`, `/cadastro`, `/manutencao`, `/privacidade`, `/termos`, `/u/[username]`, `/add/[username]`
- **Webhooks públicos:** `/api/auth/*`, `/api/pluggy/webhook`, `/api/strava/webhook`
- **Proteção admin:** `/admin/*` e `/api/admin/*` restritos por whitelist de emails (`ADMIN_EMAILS`)
- **Redirect:** Usuários não autenticados → `/welcome`; Usuários logados em `/login` ou `/cadastro` → `/`

### Admin Access (`src/lib/admin.ts`)
```typescript
export function isAdmin(email: string | null | undefined): boolean
// Verifica contra ADMIN_EMAILS env var (lista separada por vírgula)
```

### Variáveis de Ambiente
| Variável | Uso |
|----------|-----|
| `DATABASE_URL` | Conexão PostgreSQL (Supabase) |
| `NEXTAUTH_SECRET` | Chave JWT |
| `NEXTAUTH_URL` | URL base (https://lumeonapp.com) |
| `OPENAI_API_KEY` | API OpenAI |
| `PLUGGY_CLIENT_ID` / `_SECRET` | Open Finance |
| `GOOGLE_CLIENT_ID` / `_SECRET` | Google Calendar OAuth |
| `ADMIN_EMAILS` | Whitelist de administradores |
| `EVOLUTION_API_URL` / `_KEY` / `_INSTANCE` | WhatsApp (Evolution API) |
| `RUNPOD_API_KEY` | GPU rendering |
| `BLENDERKIT_API_KEY` | Assets 3D (opcional) |

---

## 5. Banco de Dados (PostgreSQL + Prisma)

### Visão Geral
- **Provider:** PostgreSQL (Supabase-hosted)
- **ORM:** Prisma 5.22.0
- **Schema:** 1.236 linhas, 41 modelos, 1 enum principal (`AiUsageType` com 20 valores)
- **Relações:** Cascata em `onDelete` para a maioria dos modelos ligados a User

### Modelos por Domínio

#### Core (Usuário e Gamificação)
| Modelo | Campos-chave | Descrição |
|--------|-------------|-----------|
| `User` | id, name, email, password, username, profilePublic, lastSeenAt | Usuário principal (67 relações) |
| `UserStats` | totalXp, totalCoins, globalStreak, level, title, bestStreak, perfectStreak, streakShields, shieldedDates | Estado de gamificação |
| `UserBadge` | userId, badgeId, unlockedAt | Badges conquistados |
| `Settings` | checkInTime, checkOutTime, waterGoalMl, dashboardLayout, pageLayouts, colorMode, palette, nightRoutine, whatsapp* (13 campos notif) | Preferências |

#### Hábitos e Dia
| Modelo | Campos-chave | Descrição |
|--------|-------------|-----------|
| `Habit` | name, icon, monthlyGoal, dailyFrequency, category, weekdays, position, tag | Definição de hábito |
| `Completion` | habitId, date, count | Marcação diária |
| `Day` | date, checkInAt, checkOutAt, status | Registro diário (check-in/out) |

#### Tarefas e Lembretes
| Modelo | Campos-chave | Descrição |
|--------|-------------|-----------|
| `Task` | title, date, type, priority, completed, position, recurrence, tag | Tarefa |
| `Subtask` | text, completed, position | Subtarefa |
| `Reminder` | title, amount, dueDate, resolved | Lembrete financeiro |

#### Finanças
| Modelo | Campos-chave | Descrição |
|--------|-------------|-----------|
| `Category` | name, emoji, color, isDefault | Categoria de transação |
| `Transaction` | type, amount, date, note, categoryId | Transação manual |
| `PluggyItem` | pluggyItemId, connectorName, status | Conexão bancária (Open Finance) |
| `PluggyAccount` | type, name, balance, creditLimit, billDueDay | Conta bancária |
| `PluggyTransaction` | description, amount, date, type, aiCategory, aiEmoji | Transação importada |
| `PluggyLoan` | productName, outstandingBalance, monthlyPayment, CET | Empréstimo |
| `MerchantCategory` | merchantKey, aiCategory, aiEmoji, macroGroup | Cache de categorização AI |
| `PluggyWebhookLog` | eventId, event, payload | Log de webhooks Pluggy |
| `AiFinancialAnalysis` | analysisJson, dataHash, expiresAt | Cache de análise financeira |

#### Alimentação
| Modelo | Campos-chave | Descrição |
|--------|-------------|-----------|
| `Meal` | date, type, quality, caloriesKcal, proteinG, carbsG, fatG | Refeição |
| `MealItemEstimate` | name, portion, caloriesKcal, proteinG, carbsG, fatG | Item estimado por IA |
| `MealPlan` | objective, planJson, dailyCalories, dailyProteinG | Plano alimentar |
| `WaterIntake` | date, milliliters, goalReached | Hidratação |
| `BarcodeProduct` | barcode, name, caloriesKcal, proteinG, carbsG, fatG | Produto por código de barras |

#### Treinos e Cardio
| Modelo | Campos-chave | Descrição |
|--------|-------------|-----------|
| `Exercise` | name, muscleGroup, equipment, category | Exercício (global ou custom) |
| `WorkoutTemplate` | name, label, color, isAiGenerated | Ficha de treino |
| `WorkoutExercise` | targetSets, targetReps, targetRestSec, supersetGroup | Exercício na ficha |
| `WorkoutSession` | date, startedAt, finishedAt, durationSec, status | Sessão de treino |
| `WorkoutSet` | reps, weightKg, durationSec, isWarmup, isDropset | Série executada |
| `TrainingPlan` | goal, frequency, level, equipment, planJson | Plano de treino AI |
| `CardioSession` | activityType, distanceMeters, avgPaceSec, elevationGain | Sessão cardio |
| `StravaIntegration` | stravaAthleteId, accessToken, refreshToken | Integração Strava |

#### Calendário e Produtividade
| Modelo | Campos-chave | Descrição |
|--------|-------------|-----------|
| `Event` | title, startDate, startTime, endDate, endTime, recurrence, googleEventId | Evento |
| `GoogleCalendarIntegration` | accessToken, refreshToken, calendarId | OAuth Google |
| `PomodoroState` | phase, status, currentCycle, workDuration, shortBreakDuration | Timer Pomodoro |
| `WorkTimerState` | elapsed, running, mode, restElapsed | Cronômetro de trabalho |
| `WorkSession` | date, workSeconds, restSeconds | Sessão de trabalho |

#### Social
| Modelo | Campos-chave | Descrição |
|--------|-------------|-----------|
| `Friendship` | requesterId, addresseeId, status (pending/accepted/rejected) | Amizade |
| `Conversation` | user1Id, user2Id | Conversa |
| `Message` | senderId, type (text/image), content, readAt | Mensagem |
| `MessageReaction` | emoji | Reação |

#### Notificações
| Modelo | Campos-chave | Descrição |
|--------|-------------|-----------|
| `NotificationLog` | category, title, body, status, dedupeKey | Log de notificação enviada |
| `NotificationSchedule` | category, qualifier, scheduledFor, payload | Agendamento |
| `InAppNotification` | type, title, body, icon, actionUrl, read | Notificação in-app |
| `LuMessage` | role, channel (voice/whatsapp), content, actions | Histórico Lu |

#### Renderização e Loja
| Modelo | Campos-chave | Descrição |
|--------|-------------|-----------|
| `RenderJob` | status, templateFile, gpuType, podId, durationSec, costCents | Job de render |
| `RoomTemplate` | name, slug, rarity, priceCoins, previewUrl, blendFile | Template de quarto |
| `UserRoomPurchase` | templateId, paidCoins, isFreeGift | Compra de quarto |
| `UserRoom` | templateId, characterId | Quarto ativo |
| `CharacterTemplate` | name, blendFile, frames, fps, spawnZ, spawnRotZ, collectionHint | Template de personagem |
| `UserCharacterPurchase` | characterId, paidCoins, isFreeGift | Compra de personagem |
| `RoomCharacterRender` | templateId, characterId, status, outputUrl, stage, currentFrame | Cache de render |

#### Território (H3 Hexágonos)
| Modelo | Campos-chave | Descrição |
|--------|-------------|-----------|
| `HexTerritory` | h3Index, ownerId, capturedAt | Hexágono capturado |
| `TerritoryStats` | totalHexes, totalDistanceM, hexesStolen, hexesLost | Estatísticas |

#### Admin e Auditoria
| Modelo | Campos-chave | Descrição |
|--------|-------------|-----------|
| `AuditLog` | action, amount, field, before, after, source, detail, snapshot | Ledger de gamificação |
| `AdminTodo` | title, category, status, priority | Tarefas do projeto |
| `ManualCost` | description, category, costCents, date, recurring | Custos manuais |
| `AiUsageLog` | type, inputTokens, outputTokens, costCents | Custo IA por usuário |

### Índices Importantes
- `User`: email (unique), username (unique)
- `Habit/Completion/Task/Transaction`: `@@index([userId])`, `@@index([userId, date])`
- `AuditLog`: `@@index([userId, createdAt])`, `@@index([userId, action])`, `@@index([createdAt])`
- `PluggyTransaction`: `@@index([pluggyAccountId, date])`
- `Day`: `@@unique([userId, date])`, `@@index([userId, status])`

---

## 6. Rotas de API (153 rotas)

### Autenticação
| Rota | Método | Descrição |
|------|--------|-----------|
| `/api/auth/[...nextauth]` | GET/POST | Handler NextAuth |

### Dia (Check-in/Check-out)
| Rota | Método | Descrição |
|------|--------|-----------|
| `/api/day/check-in` | POST | Registra check-in do dia |
| `/api/day/check-out` | POST | Registra check-out + bônus XP |
| `/api/day/undo-check-in` | POST | Desfaz check-in |
| `/api/day/undo-check-out` | POST | Desfaz check-out |
| `/api/day/pattern-analysis` | GET | Análise AI de padrões |

### Hábitos
| Rota | Método | Descrição |
|------|--------|-----------|
| `/api/habits` | GET/POST | CRUD de hábitos |
| `/api/habits/[id]` | PATCH/DELETE | Editar/excluir hábito |
| `/api/habits/reorder` | PUT | Reordenar hábitos |
| `/api/habits/streak` | GET | Dados de streak |
| `/api/completions/toggle` | POST | Marcar/desmarcar hábito |

### Tarefas
| Rota | Método | Descrição |
|------|--------|-----------|
| `/api/tasks` | GET/POST | CRUD de tarefas |
| `/api/tasks/[id]` | PATCH/DELETE | Editar/excluir tarefa |
| `/api/tasks/[id]/subtasks` | GET/POST | Subtarefas |
| `/api/tasks/[id]/subtasks/[subtaskId]` | PATCH/DELETE | CRUD subtarefa |
| `/api/tasks/reorder` | PUT | Reordenar tarefas |
| `/api/tasks/summary` | GET | Resumo de tarefas |
| `/api/tasks/recurring/generate` | POST | Gerar recorrentes |

### Finanças
| Rota | Método | Descrição |
|------|--------|-----------|
| `/api/transactions` | GET/POST | CRUD transações |
| `/api/transactions/[id]` | PATCH/DELETE | Editar/excluir |
| `/api/transactions/import/parse` | POST | Parse CSV/PDF |
| `/api/transactions/import/confirm` | POST | Confirmar importação |
| `/api/finance/summary` | GET | Resumo financeiro |
| `/api/finance/analysis` | GET/POST | Análise AI |
| `/api/finance/category-breakdown` | GET | Despesas por categoria |
| `/api/finance/balance-chart` | GET | Gráfico de balanço |
| `/api/finance/income-expense-chart` | GET | Entrou vs Saiu |
| `/api/finance/type-transactions` | GET | Transações por tipo |
| `/api/reminders` | GET/POST | Lembretes financeiros |
| `/api/reminders/[id]` | PATCH/DELETE | CRUD lembrete |

### Open Finance (Pluggy)
| Rota | Método | Descrição |
|------|--------|-----------|
| `/api/pluggy/connect-token` | POST | Token de conexão |
| `/api/pluggy/items` | GET | Listar itens conectados |
| `/api/pluggy/items/[id]` | DELETE | Desconectar item |
| `/api/pluggy/items/[id]/sync` | POST | Forçar sincronização |
| `/api/pluggy/accounts` | GET | Contas bancárias |
| `/api/pluggy/accounts/[id]/config` | PATCH | Configurar conta |
| `/api/pluggy/transactions` | GET | Transações bancárias |
| `/api/pluggy/transactions/classify` | POST | Classificar com AI |
| `/api/pluggy/credit-cards` | GET | Resumo cartões |
| `/api/pluggy/loans` | GET | Empréstimos |
| `/api/pluggy/webhook` | POST | Webhook Pluggy (público) |

### Alimentação
| Rota | Método | Descrição |
|------|--------|-----------|
| `/api/meals` | GET/POST | CRUD refeições |
| `/api/meals/[id]` | PATCH/DELETE | Editar/excluir |
| `/api/meals/macros` | GET | Macros do dia |
| `/api/meals/analysis` | GET | Análise AI |
| `/api/meals/estimate-text` | POST | Estimativa por texto |
| `/api/meals/estimate-photo` | POST | Estimativa por foto |
| `/api/meals/estimate-label` | POST | Estimativa por rótulo |
| `/api/meals/estimate-barcode` | POST | Busca por código |
| `/api/meals/barcode-product` | POST | Cadastrar produto |
| `/api/meals/plan` | GET/POST/PATCH | Plano alimentar AI |
| `/api/meals/plan/swap` | POST | Trocar refeição do plano |
| `/api/water` | GET/POST | Hidratação |
| `/api/water/[id]` | PATCH | Editar água |

### Treinos
| Rota | Método | Descrição |
|------|--------|-----------|
| `/api/training/templates` | GET/POST | Fichas de treino |
| `/api/training/templates/[id]` | PATCH/DELETE | Editar ficha |
| `/api/training/templates/[id]/exercises` | GET/POST | Exercícios da ficha |
| `/api/training/templates/reorder` | PUT | Reordenar fichas |
| `/api/training/exercises` | GET | Buscar exercícios |
| `/api/training/exercises/[id]/tips` | GET | Dicas do exercício (AI) |
| `/api/training/sessions` | GET/POST | Sessões de treino |
| `/api/training/sessions/[id]` | PATCH/DELETE | Editar sessão |
| `/api/training/sessions/[id]/sets` | POST | Registrar série |
| `/api/training/plan` | GET/POST/PATCH | Plano de treino AI |
| `/api/training/cardio` | GET/POST | Sessões cardio |
| `/api/training/cardio/[id]` | PATCH/DELETE | Editar cardio |
| `/api/training/stats` | GET | Estatísticas |

### Strava
| Rota | Método | Descrição |
|------|--------|-----------|
| `/api/strava/connect` | GET | Iniciar OAuth |
| `/api/strava/callback` | GET | Callback OAuth |
| `/api/strava/disconnect` | POST | Desconectar |
| `/api/strava/sync` | POST | Sincronizar atividades |
| `/api/strava/webhook` | GET/POST | Webhook (público) |

### Calendário
| Rota | Método | Descrição |
|------|--------|-----------|
| `/api/events` | GET/POST | CRUD eventos |
| `/api/events/[id]` | PATCH/DELETE | Editar/excluir |
| `/api/google-calendar/connect` | GET | OAuth Google |
| `/api/google-calendar/callback` | GET | Callback OAuth |
| `/api/google-calendar/disconnect` | POST | Desconectar |
| `/api/google-calendar/sync` | POST | Sincronizar |

### Gamificação
| Rota | Método | Descrição |
|------|--------|-----------|
| `/api/stats` | GET | XP, coins, level, streak |
| `/api/badges` | GET | Badges do usuário |
| `/api/badges/check` | POST | Verificar e desbloquear badges |
| `/api/streak-shields/buy` | POST | Comprar escudo (10 coins) |

### Social
| Rota | Método | Descrição |
|------|--------|-----------|
| `/api/friends` | GET/POST | Listar/adicionar amigos |
| `/api/friends/[id]` | PATCH/DELETE | Aceitar/rejeitar/remover |
| `/api/friends/search` | GET | Buscar usuários |
| `/api/messages` | GET | Listar conversas |
| `/api/messages/[conversationId]` | GET/POST | Mensagens |
| `/api/messages/[conversationId]/reactions` | POST | Reagir |
| `/api/messages/unread` | GET | Contagem não-lidas |
| `/api/ranking` | GET | Leaderboard |

### Notificações WhatsApp
| Rota | Método | Descrição |
|------|--------|-----------|
| `/api/notifications/confirm-phone` | POST | Enviar OTP |
| `/api/notifications/verify-phone` | POST | Verificar OTP |
| `/api/notifications/status` | GET | Status da conexão |
| `/api/notifications/history` | GET | Histórico |
| `/api/notifications/unread` | GET | Não lidas |
| `/api/notifications/test` | POST | Enviar teste |

### Voz (Lu)
| Rota | Método | Descrição |
|------|--------|-----------|
| `/api/voice/process` | POST | Processar comando de voz |
| `/api/voice/transcribe` | POST | Transcrever áudio |
| `/api/voice/tts` | POST | Text-to-speech |

### Loja e Quartos
| Rota | Método | Descrição |
|------|--------|-----------|
| `/api/room` | GET | Quarto ativo |
| `/api/room/inventory` | GET | Inventário |
| `/api/room/select` | POST | Selecionar quarto |
| `/api/room/render` | POST | Disparar render |
| `/api/room/render/status` | GET | Status do render |
| `/api/shop` | GET | Catálogo da loja |
| `/api/shop/purchase` | POST | Comprar item |
| `/api/shop/claim-free` | POST | Primeiro quarto grátis |

### Território
| Rota | Método | Descrição |
|------|--------|-----------|
| `/api/territory/capture` | POST | Capturar hexágonos |
| `/api/territory/map` | GET | Mapa de territórios |
| `/api/territory/leaderboard` | GET | Ranking territorial |
| `/api/territory/stats` | GET | Estatísticas |

### Dashboard e Analytics
| Rota | Método | Descrição |
|------|--------|-----------|
| `/api/dashboard` | GET | Dados dos widgets |
| `/api/dashboard/ai-insights` | GET | Insights AI |
| `/api/month/ai-insights` | GET | Análise mensal AI |
| `/api/sync/version` | GET | Versão de sincronização |

### Timers
| Rota | Método | Descrição |
|------|--------|-----------|
| `/api/timer/pomodoro` | GET/PATCH | Estado Pomodoro |
| `/api/timer/work` | GET/PATCH | Cronômetro trabalho |
| `/api/timer/work/sessions` | GET | Histórico sessões |

### Admin
| Rota | Método | Descrição |
|------|--------|-----------|
| `/api/admin/stats` | GET | Estatísticas gerais |
| `/api/admin/costs` | GET | Centro de custos |
| `/api/admin/costs/manual` | GET/POST | Custos manuais |
| `/api/admin/renders` | GET | Jobs de render |
| `/api/admin/renders/clear-stuck` | POST | Limpar stuck |
| `/api/admin/runpod/status` | GET | Status RunPod |
| `/api/admin/runpod/start` | POST | Iniciar pod |
| `/api/admin/runpod/stop` | POST | Parar pod |
| `/api/admin/audit` | GET/POST | Logs + rollback |
| `/api/admin/whatsapp/status` | GET | Status WhatsApp |
| `/api/admin/whatsapp/send` | POST | Enviar mensagem |
| `/api/admin/whatsapp/qr` | GET | QR code conexão |
| `/api/admin/todos` | GET/POST | CRUD tarefas projeto |
| `/api/admin/todos/[id]` | PATCH/DELETE | Editar tarefa |
| `/api/admin/room-templates` | GET/POST | Templates de quarto |
| `/api/admin/room-templates/[id]` | PATCH/DELETE | Editar template |
| `/api/admin/characters` | GET/POST | Templates personagem |
| `/api/admin/characters/[id]` | PATCH/DELETE | Editar personagem |

---

## 7. Páginas (32 rotas)

### Públicas (sem autenticação)
| Rota | Descrição |
|------|-----------|
| `/welcome` | Landing page / onboarding |
| `/homepage` | Página institucional |
| `/login` | Autenticação |
| `/cadastro` | Registro |
| `/manutencao` | Página de manutenção |
| `/privacidade` | Política de privacidade |
| `/termos` | Termos de uso |
| `/u/[username]` | Perfil público |
| `/add/[username]` | Convite de amizade |

### Protegidas (requerem autenticação)
| Rota | Descrição |
|------|-----------|
| `/` | Dashboard principal (today-client.tsx) |
| `/month` | Visão mensal |
| `/finance` | Gestão financeira |
| `/meals` | Nutrição e refeições |
| `/training` | Treinos e exercícios |
| `/agenda` | Calendário |
| `/analytics` | Análises e insights |
| `/room` | Quarto 3D + loja |
| `/tools` | Ferramentas (Pomodoro, cronômetro) |
| `/profile` | Perfil do usuário |
| `/settings` | Configurações |
| `/messages` | Chat com amigos |
| `/ranking` | Leaderboard |
| `/social` | Amigos e conexões |
| `/onboarding` | Fluxo de configuração inicial |
| `/test-badges` | Teste de badges (dev) |

### Admin (requerem email na whitelist)
| Rota | Descrição |
|------|-----------|
| `/admin` | Dashboard admin (usuários, custos, adoção, retenção, heatmap) |
| `/admin/todos` | Painel de tarefas do projeto (27 itens) |
| `/admin/whatsapp` | Gerenciamento WhatsApp |
| `/admin/renders` | Pipeline de render (start/stop pods, histórico, custos GPU) |
| `/admin/costs` | Centro de custos unificado (AI + GPU) |
| `/admin/audit` | Logs de auditoria + rollback |

---

## 8. Sistema de Gamificação

### Recompensas de XP e Coins (`src/lib/constants.ts`)

| Ação | XP | Coins |
|------|-----|-------|
| Completar hábito | +5 | +1 |
| Todos os hábitos do dia | +10 | +2 |
| Completar tarefa | +3 | 0 |
| Registrar transação | +2 | 0 |
| Registrar refeição | +2 | 0 |
| Todas as refeições do dia | +5 | +1 |
| Copo de água | +1 | 0 |
| Meta de água diária | +5 | +1 |
| Resolver lembrete | +3 | 0 |
| Completar treino | +8 | +1 |
| Bônus todas as séries | +5 | +1 |
| Completar cardio | +6 | +1 |
| Cardio 5K | +3 | 0 |
| Cardio 10K | +5 | +1 |
| Capturar 10 hexágonos | +2 | 0 |
| Capturar 50 hexágonos | +5 | +1 |
| Roubar hexágono | +3 | +1 |
| Escudo de streak | — | -10 |

### Sistema de Níveis
| Nível | Título | XP Necessário |
|-------|--------|--------------|
| 1 | Iniciante | 0 |
| 2 | Aprendiz | 50 |
| 3 | Praticante | 150 |
| 4 | Dedicado | 300 |
| 5 | Consistente | 500 |
| 6 | Disciplinado | 800 |
| 7 | Guerreiro | 1.200 |
| 8 | Veterano | 1.700 |
| 9 | Mestre | 2.450 |
| 10 | Lenda | 3.450 |
| 11+ | — | +500 por nível |

### Multiplicador de Streak
| Dias consecutivos | Multiplicador |
|-------------------|--------------|
| 3+ | 1.2x |
| 7+ | 1.5x |
| 14+ | 1.8x |
| 30+ | 2.0x |

### Streaks
- **Active Streak:** dias consecutivos com ≥1 hábito completado
- **Perfect Streak:** dias consecutivos com TODOS os hábitos completados
- **Best Streak:** recorde histórico
- **Escudos:** protegem de 1 dia sem completar (máx 3/semana, 10 coins cada)
- **Auto-uso:** escudos são aplicados automaticamente ao calcular streaks

### Level-up
- Modal animado + confetti + som (`reward.m4a`) + toast de notificação

### Badges (78 badges em 12 categorias)

| Categoria | Qtd | Exemplos |
|-----------|-----|---------|
| Primeiros Passos | 6 | Primeiro Check-in, Primeiro Hábito, Identidade |
| Streaks & Consistência | 8 | Faísca (3d), Chama (7d), Incêndio (30d), Fênix (100d), Imortal (365d) |
| XP & Níveis | 8 | Centelha (100xp), Estrela (1000xp), Supernova (5000xp), Lenda (nv10) |
| Hábitos | 8 | Dia Perfeito, Semana Perfeita, Mês Perfeito, Farmacêutico |
| Finanças | 6 | Contador (50 tx), Open Finance, Analista, Economista |
| Alimentação & Água | 6 | Hidratado, Oceano (30d), Scanner, Nutricionista |
| Produtividade | 4 | Focado (10 pomodoros), Deep Work (4h), Maratonista (8h) |
| Especiais & Secretos | 5 | Voz da Lu, Explorador, Noturno, Vampiro |
| Social | 3 | Primeiro Amigo, Sociável (5), Popular (10) |
| Treino | 8 | Primeiro Treino, Consistente, Máquina (12 semanas), Caçador de PR |
| Cardio & Corrida | 8 | Primeira Corrida, 5K, 10K, Meia Maratona, Sync Strava |
| Território | 6 | Primeiro Hexágono, Conquistador (100), Império (500), Invasor |

**Raridades:** Comum, Raro, Épico, Lendário
**Badges secretos:** Voz da Lu, Explorador, Noturno, Vampiro (não mostram condição)

---

## 9. Módulos Principais

### 9.1 Hábitos
- CRUD completo com categorias (general, medicine)
- Frequência diária configurável (1-7x/dia)
- Meta mensal (padrão: 30 dias)
- Dias da semana configuráveis (ex: só seg-sex)
- Reordenação drag-drop
- Tags personalizáveis
- Horário sugerido
- Notas

**Arquivos:** `/api/habits/*`, `/api/completions/toggle`, `streak.ts`, `badges.ts`

### 9.2 Day System (Check-in/Check-out)
- Check-in matinal define o início do dia produtivo
- Check-out encerra o dia, calcula resumo, aplica multiplicador XP (1.5x)
- Undo disponível para ambos
- Análise de padrões via AI

**Arquivos:** `/api/day/*`

### 9.3 Finanças
- Transações manuais (receita/despesa) com categorias
- Open Finance via Pluggy (bancos, cartões, empréstimos)
- Classificação automática de transações via GPT-4o-mini
- Importação CSV/PDF (statement parser)
- Análise financeira AI (tendências, recomendações)
- Gráficos: balanço, entrou vs saiu, despesas por categoria
- Lembretes financeiros com notificação WhatsApp
- Cache de categorização por merchant (`MerchantCategory`)

**Arquivos:** `/api/transactions/*`, `/api/finance/*`, `/api/pluggy/*`, `pluggy-sync.ts`, `statement-parser.ts`, `ai-financial-analysis.ts`, `ai-classify.ts`

### 9.4 Alimentação
- 4 tipos de refeição: café da manhã, almoço, jantar, lanche
- 3 qualidades: saudável, OK, pesado
- Estimativa AI por texto, foto, rótulo ou código de barras
- Tracking de macros (proteína, carboidratos, gordura, calorias)
- Plano alimentar personalizado com AI
- Hidratação (meta configurável, padrão 2.5L)

**Arquivos:** `/api/meals/*`, `/api/water/*`, `ai-meals-analysis.ts`, `tdee.ts`

### 9.5 Tarefas
- Prioridades: baixa, média, alta
- Tipos: normal, draggable, recurring
- Subtarefas
- Reordenação drag-drop
- Recorrência (diária, semanal, mensal)
- Tags personalizáveis
- Descrição e horário

**Arquivos:** `/api/tasks/*`, `recurring-tasks.ts`

### 9.6 Produtividade
- **Pomodoro:** 25min trabalho + 5min pausa (configurável), ciclos, pausa longa
- **Cronômetro:** timer manual com pausa/retomada, sessões salvas
- Estado persistido no servidor (sobrevive fechamento do app)

**Arquivos:** `/api/timer/pomodoro`, `/api/timer/work`

### 9.7 Dashboard
- Grid customizável de widgets via dnd-kit
- Layout salvo por usuário (`Settings.dashboardLayout`)
- Render local instantâneo + sincronização assíncrona
- Insights AI (padrões diários, recomendações)
- Widget de quarto 3D, progresso, streaks, tarefas, água, etc.

**Arquivos:** `today-client.tsx` (~1.400 linhas), `/api/dashboard/*`

### 9.8 Calendário
- Eventos locais com CRUD completo
- Google Calendar sincronização bidirecional
- Categorias coloridas (trabalho, pessoal, saúde, educação, outro)
- Cores customizáveis (7 opções)
- Recorrência (diária, semanal, mensal)
- Notificação de eventos via WhatsApp

**Arquivos:** `/api/events/*`, `/api/google-calendar/*`, `google-calendar.ts`

### 9.9 Notificações WhatsApp
- Verificação de telefone via OTP
- 13 tipos de notificação configuráveis individualmente:
  - Check-in/Check-out
  - Lembrete de hábito
  - Lembrete de medicamento + follow-up
  - Hábitos incompletos
  - Risco de streak
  - Resumo diário
  - Evento do calendário
  - Agenda matinal
  - Insight diário
  - Lembrete financeiro
  - Território roubado
- Horário silencioso configurável (quiet hours)
- Deduplicação por chave única
- Fila de processamento

**Arquivos:** `notification-engine.ts` (767 linhas), `whatsapp-bot.ts` (1.629 linhas), `whatsapp.ts`

### 9.10 Assistente de Voz "Lu"
- Wake word via SpeechRecognition API (zero Whisper para input)
- Classificação de intenção via GPT-4o-mini
- Resposta via TTS-1 (stream PCM)
- Ações suportadas: check-in, marcar hábito, registrar refeição, criar lembrete, etc.
- Histórico persistido (`LuMessage`)
- Canal dual: voice (app) + WhatsApp
- Custo médio: ~$0.003 por interação
- Barge-in desabilitado (echo pickup)

**Arquivos:** `use-wake-word.ts`, `use-tts.ts`, `voice-fab.tsx`, `/api/voice/*`, `user-context.ts`, `actions.ts`

### 9.11 Pipeline de Render 3D
- Orquestração RunPod GPU via SSH
- Blender 5.0.1 com Cycles (64 samples, 1024px)
- RTX 4090 spot instances ($0.40/hr)
- 6 personagens com animações idle (120-134 frames)
- 4 templates de quarto com spawn points
- Cache de render (`RoomCharacterRender`)
- Fallback dinâmico: pod_1 → pod_2 → pod criado on-the-fly
- Auto-stop de pods após render
- Detecção de pod ocupado via `pgrep -x blender`
- Custo médio: $0.035-0.07 por render

**Arquivos:** `render-pipeline.ts` (701 linhas), `runpod.ts`, `/api/room/render*`

### 9.12 Loja de Quartos (Season 1)
- Templates estáticos (PNG)
- Sistema de raridade: Comum (15-30 coins), Raro (50-100), Épico (150-300), Lendário (500+), Exclusivo (conquista)
- Primeiro quarto grátis
- Inventário persistido
- Exibição: dashboard widget, perfil, perfil público
- Assets servidos via Nginx em `/rooms/`
- Admin CRUD para templates e personagens

**Arquivos:** `/api/room/*`, `/api/shop/*`, `room-display.tsx`, `room-template-card.tsx`

---

## 10. Integrações Externas

### OpenAI (GPT-4o-mini + TTS-1 + Whisper-1)
- **GPT-4o-mini:** Classificação de transações, análise financeira, estimativa nutricional, plano alimentar, insights de dashboard, insights mensais, classificação de voz/WhatsApp, plano de treino, dicas de exercícios
- **TTS-1:** Resposta de voz da Lu (stream PCM)
- **Whisper-1:** Transcrição de áudio WhatsApp
- **Tracking:** `AiUsageLog` registra tokens e custo por usuário

### Pluggy (Open Finance)
- Conexão com bancos brasileiros
- Sincronização de contas, transações, cartões de crédito, empréstimos
- Webhooks para atualização automática
- Classificação automática de transações com cache por merchant

### Google Calendar
- OAuth 2.0 (connect/disconnect)
- Sincronização bidirecional de eventos
- Suporte a recorrência
- Refresh automático de token

### Strava
- OAuth 2.0 (connect/disconnect)
- Sincronização de atividades cardio
- Webhooks para novos treinos
- Métricas: distância, pace, FC, elevação, calorias

### WhatsApp (Baileys + Evolution API)
- Baileys v6.7.21 para conexão direta
- Evolution API como wrapper
- Envio de mensagens programadas
- Recebimento e processamento de mensagens (bot Lu)
- Transcrição de áudio
- QR code para conexão

### RunPod
- API GraphQL para gerenciamento de pods
- SSH para execução de comandos
- SCP para transferência de arquivos
- Status check e auto-stop
- Pods fixos + criação dinâmica como fallback

---

## 11. Sistema de Treinos

### Estrutura
- **Exercise:** banco global de exercícios (nome, grupo muscular, equipamento, categoria)
- **WorkoutTemplate:** fichas personalizadas ou geradas por AI
- **WorkoutExercise:** exercícios dentro da ficha (séries, reps, descanso, superset)
- **WorkoutSession:** sessão de treino (duração, status)
- **WorkoutSet:** série executada (peso, reps, warmup, dropset)
- **TrainingPlan:** plano gerado por AI (objetivo, frequência, nível)

### Funcionalidades
- Criação manual de fichas ou geração via AI
- Registro de séries com peso e repetições
- Superset grouping
- PR (Personal Record) tracking
- Estatísticas de volume e frequência
- Dicas de exercícios via AI

### Cardio
- Registro manual ou sincronização Strava
- Tipos: corrida, caminhada, ciclismo, natação, trilha
- Métricas: distância, pace, FC, elevação, calorias
- Polyline encoding para mapa

### Território (H3 Hexágonos)
- Corridas geram captura de hexágonos no mapa
- Sistema PvP: roubar hexágonos de amigos
- Estatísticas: total, roubados, perdidos
- Leaderboard territorial
- Notificação quando hexágono é roubado

---

## 12. Design System

### Tema
- **Nome:** Cyberpunk Controlled — "Luz que organiza o caos"
- **Modo:** Dark mode only (light mode experimental)
- **Fonte:** Inter (--font-inter)
- **Breakpoint mobile:** `lg:` (1024px)

### Paleta de Cores (Violet — default)
```
Primary-500: #8B5CF6 (Violet Pulse)
Neon Blue:   #00E5FF
Neon Magenta: #FF2E9F
Neon Pink:    #FF4FD8
Surface Base:     rgb(11, 15, 26)
Surface Card:     rgb(15, 23, 42)
Surface Elevated: rgb(17, 24, 39)
Surface Skeleton: rgb(30, 41, 59)
Texto primário:   #EDEDED
Texto secundário: #8A8F98
```

### CSS Variables (`globals.css`)
- Cores definidas como variáveis CSS (valores RGB sem `rgb()`)
- Tailwind consome via `rgb(var(--primary-500) / <alpha-value>)`
- Suporte a paletas alternativas (violet, blue)
- Glow effects com máximo 35% opacidade

### Componentes de UI
- Cards com `bg-surface-card`, `rounded-2xl`, bordas `border-zinc-800`
- Botões com hover states e transições
- Modais com backdrop blur
- Skeletons para loading states
- Toast notifications (top-right)
- Confetti animation para level-up

---

## 13. Auditoria e Segurança

### AuditLog (Ledger de Gamificação)
- **Ações rastreadas:** xp_earn, xp_lose, coins_earn, coins_spend, shield_buy, shield_use, badge_unlock, room_purchase, character_purchase, streak_update, level_up, admin_rollback
- **Sources:** habit, task, water, meal, transaction, reminder, checkout, shield_buy, shop, whatsapp, admin
- **Snapshot:** JSON completo do UserStats no momento (para rollback)
- **Fire-and-forget:** não bloqueia a resposta

### Rollback
- `rollbackUser(userId, targetDate)`: restaura UserStats de um snapshot anterior
- `rollbackAll(targetDate)`: rollback em massa
- Remove badges, compras de quartos e personagens criados após a data
- Cria log `admin_rollback`

### Detecção de Anomalias
- XP ganho > 100 em uma ação
- Coins ganhos > 50 em uma ação
- Mais de 20 badges no mesmo dia
- Coins negativos
- Level subiu mais de 2 de uma vez

### Segurança da Aplicação
- Middleware protege todas as rotas não-públicas
- Admin restrito por whitelist de emails
- Senhas hasheadas com bcryptjs (12 rounds)
- JWT stateless (sem dados sensíveis no token)
- Webhooks públicos apenas para `/api/pluggy/webhook`, `/api/strava/webhook`, `/api/auth/*`

---

## 14. Tracking de Custos

### AI Costs (`AiUsageLog`)
- Tipo, tokens de entrada/saída, custo em centavos
- 20 tipos de uso rastreados (enum `AiUsageType`)
- Agregação por usuário e por tipo
- Dashboard admin com donut chart e breakdown

### GPU Costs (`RenderJob`)
- Duração, tipo de GPU, pod ID, custo em centavos
- Rastreamento por usuário
- Dashboard admin com histórico

### Custos Manuais (`ManualCost`)
- VPS, domínio, banco de dados, storage, serviços
- Recorrentes vs pontuais
- Dashboard admin consolidado

### Centro de Custos (`/admin/costs`)
- Visão unificada AI + GPU + manual
- Donut chart (total por categoria)
- Gráfico diário empilhado (tendências)
- Breakdown por tipo
- Tabela por usuário

---

## 15. Infraestrutura e Deploy

### Servidor VPS
- **OS:** Ubuntu Linux 6.8.0-90-generic
- **Node:** v22.19.0 (via nvm)
- **Porta:** 3000
- **Domínio:** lumeonapp.com
- **Nginx:** reverse proxy em `/etc/nginx/sites-enabled/lumeonapp.com`

### Build
```bash
sudo PATH=/root/.nvm/versions/node/v22.19.0/bin:$PATH \
  /root/.nvm/versions/node/v22.19.0/bin/node \
  /root/.nvm/versions/node/v22.19.0/bin/npm run build
```

### Start
```bash
sudo bash -c 'export PATH=/root/.nvm/versions/node/v22.19.0/bin:$PATH && \
  nohup npm start > /dev/null 2>&1 &'
```

### Assets Estáticos
- Rooms: `/home/ubuntu/lumeon/assets/rooms/{previews,thumbnails}` → servidos via Nginx em `/rooms/`
- Renders: `/home/ubuntu/lumeon/public/renders/` → servidos via Next.js

### Banco de Dados
- PostgreSQL hospedado no Supabase
- Conexão via `DATABASE_URL` (connection string)
- Migrations via `prisma db push`
- Seed via `npx tsx prisma/seed.ts`

### Scripts npm
| Script | Comando |
|--------|---------|
| `dev` | `next dev` |
| `build` | `next build` |
| `start` | `next start` |
| `lint` | `next lint` |
| `db:generate` | `prisma generate` |
| `db:push` | `prisma db push` |
| `db:seed` | `npx tsx prisma/seed.ts` |
| `db:studio` | `prisma studio` |
| `db:reset` | `prisma db push --force-reset && npm run db:seed` |
| `setup` | `npm run db:generate && npm run db:push && npm run db:seed` |

---

## 16. Pipeline de Render 3D (Detalhado)

### Regra Absoluta
Renders SEMPRE via RunPod GPU, NUNCA pela VPS local.

### Estrutura de Assets
```
/home/ubuntu/lumeon/assets/blender/
├── templates/
│   ├── room_template_v1.blend     # Quarto v1 (character_spawn empty)
│   ├── room_template_v2.blend     # Quarto v2
│   └── room_template_v4.blend     # Retro Lounge (Épico, 150 coins)
├── library/
│   ├── character_girl_011.blend   # Elizabeth (134f, 24fps)
│   ├── character_men_011.blend    # Mark (134f, 24fps)
│   ├── character_men_022.blend    # Daniel (134f, 24fps)
│   ├── character_omniman_055.blend # Omni Man (120f, 24fps, FloatingIdle_V4)
│   ├── character_wolverine_007.blend # Wolverine (120f, 24fps)
│   └── character_daredevil_009.blend # Daredevil (120f, 24fps)
├── library_old/                   # Backup de versões antigas
├── scripts/
│   ├── render_character_in_room.py # Script principal de render
│   ├── validate_spawn.py          # Validação EEVEE de posição
│   ├── fix_and_render.py          # Fix world + render Cycles
│   ├── render_catalog.py          # Render sem personagem para catálogo
│   └── render_cycles_test.py      # Benchmark de performance
└── animations/
    ├── omniman_floating_v4.py     # Animação floating idle final
    ├── omniman_arrival.py         # Animação de chegada
    └── bake_floating_v4.py        # Script de bake
```

### Personagens (DB CharacterTemplate)
| Nome | Arquivo | Frames | FPS | SpawnZ | SpawnRotZ | Collection Hint |
|------|---------|--------|-----|--------|-----------|----------------|
| Elizabeth | character_girl_011.blend | 134 | 24 | 0 | 0 | — |
| Mark | character_men_011.blend | 134 | 24 | 0 | 0 | — |
| Daniel | character_men_022.blend | 134 | 24 | 0 | 0 | — |
| Omni Man | character_omniman_055.blend | 120 | 24 | 0.35 | 0 | Omni Man Animated |
| Wolverine | character_wolverine_007.blend | 120 | 24 | 0 | 0 | Wolvorin V1-Rigged-Lowpoly |
| Daredevil | character_daredevil_009.blend | 120 | 24 | 0 | 0 | DareDevil V2 - Rigged - Lowpoly |

### Configuração de Render
- **Engine:** Cycles GPU (OPTIX → CUDA fallback)
- **Samples:** 64
- **Resolução:** 1024x1024
- **FPS output:** 12
- **Formato:** PNG frames → FFmpeg → MP4
- **Tempo médio/frame:** ~6 segundos
- **Custo estimado:** 134 frames = ~13 min = ~$0.09

### Fluxo do Pipeline
1. **Cache check:** Se `RoomCharacterRender.status=completed`, retorna MP4 existente
2. **Pod selection:** Tenta pod_1 → pod_2 → cria pod spot dinâmico
3. **Busy check:** `pgrep -x blender` para verificar se pod está ocupado
4. **SCP upload:** Template + character + script para pod
5. **Render:** Blender append(character) → position(spawn) → render(Cycles)
6. **Encode:** FFmpeg frames → MP4
7. **SCP download:** MP4 de volta para VPS
8. **DB update:** `RoomCharacterRender.status=completed, outputUrl=path`
9. **Auto-stop:** Pod parado/terminado no bloco `finally`

### RunPod
- **Pods fixos:** `cife6jcbjjamcs` (pod 1), `82m8r3pqzgcput` (pod 2)
- **GPU:** RTX 4090
- **Volume:** 5GB
- **Tipo:** Spot ($0.40/hr)
- **Blender:** 5.0.1 em `/workspace/blender-5.0.1-linux-x64/`
- **Fallback dinâmico:** Cria pod spot e termina após uso

---

## 17. Sistema Social

### Amizades
- Envio/aceitação/rejeição de pedidos
- Status: pending → accepted / rejected
- Busca por username
- Convite via link (`/add/[username]`)

### Mensagens
- Chat 1-para-1 entre amigos
- Tipos: texto e imagem
- Reações com emoji
- Contagem de não-lidas
- Ordenação por última mensagem

### Perfil Público
- URL: `/u/[username]`
- Exibe: nome, avatar, nível, badges, quarto ativo
- Configurável (público/privado)

### Ranking
- Leaderboard por XP
- Filtro por amigos
- Territorial ranking (hexágonos)

### In-App Notifications
- Tipos: friend_request, friend_accepted, level_up, badge_unlocked, streak_milestone, perfect_day
- Marcação de lido
- Ícone e ação URL

---

## 18. Arquivos de Biblioteca (Top 15 por tamanho)

| Arquivo | Linhas | Descrição |
|---------|--------|-----------|
| `whatsapp-bot.ts` | 1.629 | Bot WhatsApp: processamento de mensagens, fila de conversação, transcrição de áudio, ações multi-turno |
| `notification-engine.ts` | 767 | Motor de notificações: 13 tipos, agendamento, quiet hours, deduplicação |
| `render-pipeline.ts` | 701 | Pipeline RunPod: SSH, SCP, Blender, FFmpeg, cache, auto-stop |
| `badges.ts` | 590 | Sistema de badges: 78 badges, 12 categorias, avaliação por trigger |
| `strava-sync.ts` | 481 | Sincronização Strava: OAuth, atividades, métricas |
| `user-context.ts` | 462 | Contexto de usuário para AI: system prompt, parsing de ações |
| `ai-dashboard-analysis.ts` | 433 | Análise AI do dashboard: padrões, streaks, recomendações |
| `constants.ts` | 429 | Constantes: XP, coins, níveis, badges, categorias, raridades |
| `statement-parser.ts` | 427 | Parser de extratos bancários: CSV/PDF → transações |
| `ai-financial-analysis.ts` | 364 | Análise financeira AI: tendências, gastos, previsões |
| `audit.ts` | 367 | Auditoria: log, rollback, detecção de anomalias |
| `whatsapp.ts` | 358 | Wrapper Baileys/Evolution: envio/recebimento, mídia |
| `ai-meals-analysis.ts` | 356 | Análise nutricional AI: macros, qualidade, sugestões |
| `pluggy-sync.ts` | 343 | Sincronização Pluggy: contas, transações, classificação |
| `actions.ts` | 342 | Handlers de ação: hábitos, tarefas, refeições, transações |

---

## 19. Roadmap de Seasons

### Season 1 (Atual)
- Templates estáticos (PNG)
- Moeda: apenas coins
- Raridades: Comum → Raro → Épico → Lendário → Exclusivo
- Primeiro quarto grátis
- 4 templates de quarto disponíveis
- 6 personagens disponíveis

### Season 1.1 (Próxima)
- Seleção de personagem dentro do template
- Preview de personagem no quarto antes de comprar
- UI de seleção de personagem

### Season 2 (Futura)
- Gems (moeda premium)
- Personalização por slot (cama, mesa, parede, etc.)
- Renders animados (MP4 em vez de PNG)
- Stripe para compras reais
- Marketplace de itens

---

## 20. Resumo de Métricas

### Codebase
- **153** rotas de API
- **32** páginas
- **172** componentes React
- **38** módulos de biblioteca (12.004 linhas)
- **41** modelos no banco de dados
- **78** badges definidos
- **13** tipos de notificação WhatsApp
- **20** tipos de uso AI rastreados
- **6** personagens 3D
- **4** templates de quarto
- **12** categorias de badges
- **10** níveis com títulos
- **30** dependências de produção

### Integrações
- OpenAI (GPT-4o-mini, TTS-1, Whisper-1)
- Pluggy (Open Finance)
- Google Calendar (OAuth)
- Strava (OAuth + webhooks)
- WhatsApp (Baileys + Evolution API)
- RunPod (GPU rendering)
- H3 (hexágonos geoespaciais)
- Leaflet (mapas)

### Custos Operacionais Rastreados
- **AI:** GPT-4o-mini (~$0.003/interação de voz), TTS-1, Whisper-1
- **GPU:** Renders Blender (~$0.035-0.07/render)
- **Infra:** VPS, domínio, banco de dados (custos manuais)

---

*Relatório gerado automaticamente em 05/03/2026.*
