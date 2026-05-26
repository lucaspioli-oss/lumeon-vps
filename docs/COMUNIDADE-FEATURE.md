# 🌐 LUMEON - FEATURE: COMUNIDADE (TRIBOS)

## 📅 Status: 0% — SPEC APROVADO, AGUARDANDO INÍCIO
**Última atualização:** 2026-05-15
**Decisão de stack:** Next.js (não Flutter — manter consistência com app principal)

---

## 🎯 OBJETIVO

Adicionar feature de Comunidade ao Lumeon, permitindo que usuários se conectem em **Tribos** organizadas por objetivos de vida (Físico, Dinheiro, Disciplina, etc.). Sistema com **reputação contextual** e **títulos exclusivos** por tribo, gamificando a contribuição saudável entre usuários.

---

## 🧭 DECISÕES DE PRODUTO (TODAS APROVADAS PELO LUCAS)

### Estrutura
- **8 Tribos oficiais** (criadas via seed) + sub-tribos criadas por usuários
- Sub-tribos exigem **aprovação manual do admin** antes de ficarem visíveis
- Criador da sub-tribo aprovada vira **owner/moderador** dela

### Acesso
- **Aberto a TODOS os usuários** (Lumeon é trial-or-paid; ambos podem participar)

### Interação
- **Feed de posts** (texto + imagem) — sem chat em tempo real no MVP
- **Likes em posts e comentários**
- **Comentários simples** (sem threads aninhadas no MVP)

### Reputação
- **Mix de mecânicas:**
  - Likes em posts (+2 pts) e comentários (+1 pt) recebidos
  - **Endorsements de perfil** (+10 pts cada, único por par/tribo) — usuário endossa outro publicamente
  - Criar post (até 3 primeiros do dia dão +1 pt; resto livre sem cap)
- **Pesos iguais** (não há vote-weight por rank — manter simples)
- **5 ranks padronizados** (estrutura), com **nomes customizados por tribo**

### Títulos Especiais
- Apenas **admins** podem atribuir
- Aparecem **acima** do rank automático
- Cada título tem cor/glow/animação únicos
- Admin pode **revogar** títulos
- Admin pode **banir usuários** das comunidades (global ou por tribo)

### Visual
- **VISUALMENTE IMPACTANTE** (decisão explícita do Lucas)
- Combinação de: borda gradiente no avatar + nome com text-gradient + badge ao lado
- Rank 5 (Lendário) com **animação rotacional + shimmer holográfico**
- Títulos especiais com **partículas/sparkle** no hover
- Estética cyberpunk controlled (max 35% glow opacity por design system)

---

## 🌍 8 TRIBOS OFICIAIS

| # | Tribo | Slug | Objetivo | Módulo-pai | Cor tema |
|---|-------|------|----------|------------|----------|
| 1 | 🏋️ Físico | `fisico` | Academia, hipertrofia, performance | treino | #FF2E9F |
| 2 | 💰 Dinheiro | `dinheiro` | Investimentos, FIRE, renda extra | financeiro | #00E5FF |
| 3 | 🧠 Disciplina | `disciplina` | Hábitos, foco, anti-procrastinação | habitos | #8B5CF6 |
| 4 | 🥗 Saúde & Nutrição | `saude` | Alimentação, dieta, biohacking | refeicao | #10B981 |
| 5 | 🎯 Produtividade | `produtividade` | Deep work, sistemas, GTD | ferramentas | #F59E0B |
| 6 | 📚 Aprendizado | `aprendizado` | Estudos, idiomas, skills | habitos | #EC4899 |
| 7 | 🧘 Mente & Bem-estar | `mente` | Meditação, sono, ansiedade | habitos | #A78BFA |
| 8 | 🚀 Empreendedorismo | `empreendedorismo` | Side projects, negócios, criadores | financeiro | #FF4FD8 |

### Nomes de Rank por Tribo

```ts
{
  fisico:           ["Iniciante",  "Disciplinado", "Atleta",      "Bestial",     "Lendário"],
  dinheiro:         ["Aprendiz",   "Poupador",     "Investidor",  "FIRE",        "Magnata"],
  disciplina:       ["Caótico",    "Consistente",  "Focado",      "Imparável",   "Monge"],
  saude:            ["Curioso",    "Equilibrado",  "Saudável",    "Vitalista",   "Longevo"],
  produtividade:    ["Disperso",   "Organizado",   "Eficiente",   "Mestre GTD",  "Imbatível"],
  aprendizado:      ["Aprendiz",   "Estudante",    "Praticante",  "Especialista","Sábio"],
  mente:            ["Inquieto",   "Centrado",     "Tranquilo",   "Iluminado",   "Zen"],
  empreendedorismo: ["Sonhador",   "Side-hustler", "Founder",     "Operador",    "Visionário"]
}
```

### Thresholds de Rank (estruturais, iguais pra todas tribos)

| Rank | Pontos |
|------|--------|
| 1 | 0-49 |
| 2 | 50-199 |
| 3 | 200-499 |
| 4 | 500-999 |
| 5 | 1000+ |

---

## 🧬 SCHEMA PRISMA

### Models novos (10)

```prisma
model Community {
  id              String   @id @default(cuid())
  slug            String   @unique
  name            String
  description     String   @db.Text
  coverImage      String?
  iconEmoji       String?
  themeColor      String   @default("#8B5CF6")
  glowColor       String   @default("#8B5CF6")

  moduleType      CommunityModule
  type            CommunityType   @default(USER_CREATED)
  status          CommunityStatus @default(PENDING)

  parentId        String?
  parent          Community?  @relation("SubCommunities", fields: [parentId], references: [id])
  children        Community[] @relation("SubCommunities")

  createdById     String?
  createdBy       User?    @relation("CreatedCommunities", fields: [createdById], references: [id])
  approvedById    String?
  approvedAt      DateTime?
  rejectedReason  String?

  rankConfig      Json     // [{level, name, color, glow, animated}]

  memberCount     Int      @default(0)
  postCount       Int      @default(0)

  members         CommunityMember[]
  posts           CommunityPost[]
  endorsements    CommunityEndorsement[]
  specialTitles   SpecialTitle[]
  userTitles      UserSpecialTitle[]
  bans            CommunityMemberBan[]

  createdAt       DateTime @default(now())
  updatedAt       DateTime @updatedAt

  @@index([status, type])
  @@index([moduleType])
}

enum CommunityModule {
  HABITOS
  AGENDA
  FINANCEIRO
  REFEICAO
  FERRAMENTAS
  TREINO
  QUARTO
  CUSTOM
}

enum CommunityType {
  OFFICIAL
  USER_CREATED
}

enum CommunityStatus {
  PENDING
  APPROVED
  REJECTED
  ARCHIVED
}

model CommunityMember {
  id                  String   @id @default(cuid())
  communityId         String
  community           Community @relation(fields: [communityId], references: [id], onDelete: Cascade)
  userId              String
  user                User     @relation(fields: [userId], references: [id], onDelete: Cascade)

  role                MemberRole @default(MEMBER)
  reputationPoints    Int      @default(0)
  currentRank         Int      @default(1)

  joinedAt            DateTime @default(now())

  @@unique([communityId, userId])
  @@index([userId])
  @@index([communityId, reputationPoints])
}

enum MemberRole {
  MEMBER
  MODERATOR
  OWNER
}

model CommunityPost {
  id              String   @id @default(cuid())
  communityId     String
  community       Community @relation(fields: [communityId], references: [id], onDelete: Cascade)
  authorId        String
  author          User     @relation("AuthoredPosts", fields: [authorId], references: [id])

  content         String   @db.Text
  imageUrl        String?

  likeCount       Int      @default(0)
  commentCount    Int      @default(0)

  pinned          Boolean  @default(false)
  deletedAt       DateTime?
  deletedById     String?

  comments        CommunityComment[]
  likes           CommunityLike[]

  createdAt       DateTime @default(now())
  updatedAt       DateTime @updatedAt

  @@index([communityId, createdAt(sort: Desc)])
  @@index([authorId])
}

model CommunityComment {
  id              String   @id @default(cuid())
  postId          String
  post            CommunityPost @relation(fields: [postId], references: [id], onDelete: Cascade)
  authorId        String
  author          User     @relation("AuthoredComments", fields: [authorId], references: [id])

  content         String   @db.Text
  likeCount       Int      @default(0)

  deletedAt       DateTime?
  deletedById     String?

  likes           CommunityLike[]

  createdAt       DateTime @default(now())

  @@index([postId, createdAt])
}

model CommunityLike {
  id          String   @id @default(cuid())
  userId      String
  user        User     @relation(fields: [userId], references: [id], onDelete: Cascade)

  postId      String?
  post        CommunityPost? @relation(fields: [postId], references: [id], onDelete: Cascade)
  commentId   String?
  comment     CommunityComment? @relation(fields: [commentId], references: [id], onDelete: Cascade)

  createdAt   DateTime @default(now())

  @@unique([userId, postId])
  @@unique([userId, commentId])
  @@index([userId])
}

model CommunityEndorsement {
  id              String   @id @default(cuid())
  communityId     String
  community       Community @relation(fields: [communityId], references: [id], onDelete: Cascade)
  fromUserId      String
  fromUser        User     @relation("GivenEndorsements", fields: [fromUserId], references: [id])
  toUserId        String
  toUser          User     @relation("ReceivedEndorsements", fields: [toUserId], references: [id])

  message         String?  @db.VarChar(280)

  createdAt       DateTime @default(now())

  @@unique([communityId, fromUserId, toUserId])
  @@index([toUserId])
}

model SpecialTitle {
  id              String   @id @default(cuid())
  name            String
  description     String?
  iconEmoji       String?

  communityId     String?  // null = global title
  community       Community? @relation(fields: [communityId], references: [id])

  color           String   @default("#FFD700")
  glowColor       String   @default("#FFD700")
  animationType   TitleAnimation @default(NONE)
  rarity          TitleRarity @default(SPECIAL)

  createdById     String
  createdBy       User     @relation(fields: [createdById], references: [id])

  userTitles      UserSpecialTitle[]

  createdAt       DateTime @default(now())

  @@index([communityId])
}

enum TitleAnimation {
  NONE
  PULSE
  SHIMMER
  HOLOGRAPHIC
  FIRE
  ICE
  ELECTRIC
}

enum TitleRarity {
  SPECIAL
  RARE
  EPIC
  LEGENDARY
}

model UserSpecialTitle {
  id              String   @id @default(cuid())
  userId          String
  user            User     @relation("UserTitles", fields: [userId], references: [id], onDelete: Cascade)
  titleId         String
  title           SpecialTitle @relation(fields: [titleId], references: [id], onDelete: Cascade)
  communityId     String?
  community       Community? @relation(fields: [communityId], references: [id])

  assignedById    String
  assignedAt      DateTime @default(now())
  revokedAt       DateTime?
  revokedById     String?

  @@index([userId])
  @@index([communityId])
}

model CommunityMemberBan {
  id              String   @id @default(cuid())
  communityId     String
  community       Community @relation(fields: [communityId], references: [id], onDelete: Cascade)
  userId          String
  user            User     @relation("CommunityBans", fields: [userId], references: [id], onDelete: Cascade)

  bannedById      String
  reason          String?
  bannedAt        DateTime @default(now())
  expiresAt       DateTime?

  @@unique([communityId, userId])
  @@index([userId])
}

model CommunityGlobalBan {
  id              String   @id @default(cuid())
  userId          String   @unique
  user            User     @relation("GlobalCommunityBan", fields: [userId], references: [id], onDelete: Cascade)
  bannedById      String
  reason          String?
  bannedAt        DateTime @default(now())
  expiresAt       DateTime?
}
```

### Mudanças no model `User` existente

```prisma
model User {
  // ... campos existentes ...

  // Comunidade
  dismissedCommunityAnnouncement Boolean @default(false)

  // Relações novas
  communityMemberships  CommunityMember[]
  authoredPosts         CommunityPost[]    @relation("AuthoredPosts")
  authoredComments      CommunityComment[] @relation("AuthoredComments")
  communityLikes        CommunityLike[]
  givenEndorsements     CommunityEndorsement[] @relation("GivenEndorsements")
  receivedEndorsements  CommunityEndorsement[] @relation("ReceivedEndorsements")
  createdCommunities    Community[]        @relation("CreatedCommunities")
  createdSpecialTitles  SpecialTitle[]
  specialTitles         UserSpecialTitle[] @relation("UserTitles")
  communityBans         CommunityMemberBan[] @relation("CommunityBans")
  globalCommunityBan    CommunityGlobalBan? @relation("GlobalCommunityBan")
}
```

---

## 🛣️ API ROUTES

### User-facing (~12)
- `GET    /api/communities` — lista (filtros: módulo, oficial/user, q)
- `GET    /api/communities/[slug]` — detalhe + flag isMember
- `POST   /api/communities/propose` — criar sub-tribo (status=PENDING)
- `POST   /api/communities/[slug]/membership` — entrar
- `DELETE /api/communities/[slug]/membership` — sair
- `GET    /api/communities/[slug]/posts` — feed paginado
- `POST   /api/communities/[slug]/posts` — criar post (+1pt se 1º-3º do dia)
- `POST   /api/communities/posts/[id]/like` — toggle (+2pt autor)
- `GET    /api/communities/posts/[id]/comments` — listar
- `POST   /api/communities/posts/[id]/comments` — criar comentário
- `POST   /api/communities/comments/[id]/like` — toggle (+1pt autor)
- `POST   /api/communities/[slug]/endorse/[userId]` — endossar (+10pt)
- `GET    /api/communities/[slug]/leaderboard` — top 20 por reputação

### Moderador (owner de sub-tribo)
- `DELETE /api/communities/posts/[id]` — soft delete
- `POST   /api/communities/[slug]/members/[userId]/ban` — ban tribo

### Admin
- `GET    /api/admin/communities` — todas (inclui PENDING)
- `POST   /api/admin/communities/[id]/approve`
- `POST   /api/admin/communities/[id]/reject`
- `POST   /api/admin/communities` — criar oficial
- `PATCH  /api/admin/communities/[id]` — editar
- `GET    /api/admin/special-titles`
- `POST   /api/admin/special-titles`
- `POST   /api/admin/users/[id]/special-titles` — atribuir
- `DELETE /api/admin/users/[id]/special-titles/[titleId]` — revogar
- `POST   /api/admin/users/[id]/community-ban` — ban global
- `DELETE /api/admin/users/[id]/community-ban` — unban global

### Banner + Email
- `POST   /api/user/dismiss-community-announcement` — marca como lido
- `POST   /api/admin/emails/community-launch` — dispara broadcast (admin)

---

## 📄 PÁGINAS

### Usuário
- `/communities` — grid de tribos aprovadas, filtros, botão "Propor sub-tribo"
- `/communities/[slug]` — feed + sidebar (info, leaderboard top 10, entrar/sair)
- `/communities/[slug]/membros` — lista com ranks visuais
- `/communities/propor` — form de proposta

### Admin
- `/admin/communities` — pending, aprovados, criar oficial
- `/admin/communities/[id]/editar` — editar rankConfig, cover, tema
- `/admin/titulos-especiais` — CRUD + atribuir/revogar
- `/admin/community-bans` — gerenciar bans

### Banner no /dash
- Card no topo de `/dash` com:
  - 🎉 Título "Nova aba: Comunidade"
  - Descrição curta + 2 CTAs ("Conhecer" → `/communities` e "Grupo WhatsApp" → env var)
  - Botão "Marcar como lido" (X) → POST dismiss
- Some quando `user.dismissedCommunityAnnouncement === true`

---

## 🎨 SISTEMA VISUAL (NomeNoFeed component)

Componente reusável `<UserBadgeName user={user} community={community} />` que renderiza:

1. **Avatar** com borda baseada no rank/título:
   - Rank 1: borda padrão sutil
   - Rank 2-4: borda gradient estática nas cores do rank
   - Rank 5: borda **conic-gradient rotacionando** (CSS `@keyframes spin`)
   - Título especial: sobrescreve com cor única + animação por `animationType`

2. **Nome** com text-gradient:
   - Rank 1: cor padrão
   - Rank 2+: `bg-gradient-to-r from-{color1} to-{color2} bg-clip-text text-transparent`
   - Rank 5: shimmer animation (gradient sliding com `background-position`)

3. **Badge** ao lado do nome:
   - Pill pequeno com ícone + nome do rank/título
   - Cor de fundo = rank.color com 15% opacity
   - Border = rank.color
   - Glow sutil

Implementação 100% Tailwind + CSS animations (sem libs novas).

---

## 📋 PLANO EM 3 FASES

### FASE 1 — MVP Funcional ✅ APROVADO
1. [ ] Schema Prisma + migration (`prisma migrate dev --name add_communities`)
2. [ ] Seed das 8 Tribos oficiais com rankConfig customizado
3. [ ] Lib `src/lib/community.ts` — cálculo de reputação, rank, helpers
4. [ ] APIs: list, detail, membership, posts, comments, likes
5. [ ] Página `/communities` (grid)
6. [ ] Página `/communities/[slug]` (feed + sidebar)
7. [ ] Componente `<UserBadgeName>` (visual básico, sem animações ainda)
8. [ ] Bottom-nav: adicionar tab "Comunidade"
9. [ ] APIs admin: aprovar/rejeitar sub-tribos, criar oficial
10. [ ] Página `/admin/communities`
11. [ ] Banner no `/dash` + API dismiss
12. [ ] Form `/communities/propor`

### FASE 2 — Premium & Engajamento
1. [ ] Endorsements (API + UI no perfil de outros usuários)
2. [ ] Sistema de SpecialTitle + admin panel
3. [ ] **Animações premium** no `<UserBadgeName>`:
   - Rank 5: borda rotacionando + nome shimmer
   - Títulos especiais: borda única + sparkle on hover
4. [ ] Leaderboard por tribo (page route)
5. [ ] Notificação WhatsApp quando sobe rank ou ganha título (`notification-engine.ts`)
6. [ ] Bans (community + global) + UI admin

### FASE 3 — Refinamento
1. [ ] Posts pinados/featured
2. [ ] Notificações in-app (sininho) de novos posts em tribos seguidas
3. [ ] Perfil público mostra ranks/títulos de todas tribos
4. [ ] Integração com badges existentes do Lumeon
5. [ ] Sistema de report de post + fila de moderação

---

## 📨 BROADCAST EMAIL (LANÇAMENTO)

- **Quando:** disparar JUNTO com deploy da feature (mesmo dia)
- **Para:** todos `User.email` (com `email IS NOT NULL`)
- **Conteúdo sugerido:**
  - Subject: "🌐 Comunidade Lumeon está no ar — encontre sua Tribo"
  - Body: anúncio das 8 Tribos + CTA pra `/communities` + link grupo WhatsApp
- **Implementação:** verificar infra existente em `/admin/emails`. Se já tem broadcast, reusar; se não, criar `/admin/emails/broadcast` reusável.

---

## 📱 PÓS-LANÇAMENTO

- [ ] **Post Instagram** anunciando feature (lembrete persistido na memória do Claude — `project_lumeon_community_instagram_post.md`)
- [ ] Monitorar adoção via `/admin/communities` (memberCount, postCount)

---

## ⚙️ ENV VARS NOVAS

```bash
NEXT_PUBLIC_WHATSAPP_COMMUNITY_URL=https://chat.whatsapp.com/XXXXX  # a definir
```

---

## 🔒 REGRAS DE NEGÓCIO

1. Usuário banido globalmente (`CommunityGlobalBan`) → bloqueado de TODAS APIs de comunidade
2. Usuário banido em tribo específica → bloqueado só naquela tribo
3. Sub-tribos com `status != APPROVED` → invisíveis exceto pro owner e admins
4. Endorsements são únicos por par/tribo (não pode endossar 2x mesma pessoa na mesma tribo)
5. Likes em posts/comments próprios não dão pontos (auto-like permitido visualmente, mas zero rep)
6. Cap de +1pt/post nos primeiros 3 posts do dia (anti-farming)
7. `memberCount` e `postCount` mantidos via triggers manuais nas APIs (não Prisma middleware)
8. Soft delete em posts/comments (preserva histórico de likes/rep)
