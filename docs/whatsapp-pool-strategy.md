# WhatsApp Multi-Number Pool — Estratégia de Escala

## Visão Geral
O Lumeon usa múltiplos números do WhatsApp (via Baileys) para enviar notificações em escala.
O número **primário** (conectado na tela /admin/whatsapp) é o bot interativo.
Os números do **pool** (gerenciados em /admin/system) são apenas para envio de notificações.

## Regras de Roteamento

### Mapeamento Fixo: Usuário → Número
- Usuários são ordenados por **data de criação** (mais antigo primeiro)
- A cada **30 usuários**, um número do pool é atribuído
- Exemplo: usuários 1-30 → número 1, 31-60 → número 2, 61-90 → número 3
- Se o número atribuído estiver offline, o sistema usa o próximo disponível (fallback)
- Se nenhum número do pool estiver disponível, usa o número primário

### Por que 30 usuários por número?
- Cada usuário recebe ~5 notificações/dia (check-in, check-out, hábitos, resumo, streak)
- Taxa de atividade média: ~70% dos usuários por dia
- 30 × 5 × 0.70 = **105 mensagens/dia** por número
- Limite seguro após aquecimento: **150 mensagens/dia**
- Margem de segurança: ~30%

## Aquecimento (Warmup)

### Fórmula
```
limite_diario = min(150, 20 + dias_desde_ativação × 20)
```

### Progressão
| Dia | Limite Diário | Usuários Suportados |
|-----|--------------|---------------------|
| 1   | 20           | ~6                  |
| 2   | 40           | ~12                 |
| 3   | 60           | ~17                 |
| 4   | 80           | ~23                 |
| 5   | 100          | ~29                 |
| 7   | 140          | ~40                 |
| 7+  | 150 (máx)    | ~43                 |

### Boas Práticas de Aquecimento
1. **Antes de adicionar ao pool**: usar o número pessoalmente por 2-3 dias (enviar/receber mensagens normais)
2. **Primeira semana**: deixar o sistema aumentar gradualmente (automático pela fórmula)
3. **Não pular etapas**: se um número for desconectado e reconectado, o warmup reinicia
4. **Monitorar bans**: se um número for banido, esperar 24-48h antes de tentar com outro chip

## Quando Adicionar Mais Números

### Alertas Automáticos
O sistema envia alerta WhatsApp ao admin quando:
- **Capacidade do pool > 80%** — hora de adicionar mais 1 número
- **Pool não configurado com 10+ usuários** — alerta informativo para configurar
- **Número do pool desconectou** — verificar e reconectar

### Cálculo Manual
```
números_necessários = ceil(total_usuários_ativos / 30)
```

| Usuários | Números Necessários |
|----------|---------------------|
| 1-30     | 1                   |
| 31-60    | 2                   |
| 61-90    | 3                   |
| 91-120   | 4                   |
| 121-150  | 5                   |
| 300      | 10                  |
| 1000     | 34                  |

## Como Adicionar um Número

1. Acesse `/admin/system` → seção "WhatsApp Pool"
2. Clique "Adicionar Número" e dê um nome (ex: "Número 3 - Notificações")
3. Escaneie o QR code com o WhatsApp do novo chip
4. Aguarde conexão (ficará "Conectado" em verde)
5. O sistema inicia o aquecimento automaticamente (20 msg/dia no primeiro dia)
6. Após ~7 dias, o número estará em capacidade máxima (150 msg/dia)

## Custos Estimados
- **Chip pré-pago**: ~R$15-20 (ativação única)
- **Plano mínimo**: R$0 (WhatsApp não cobra mensagens)
- **Por número**: custo zero recorrente após ativação
- **Para 1000 usuários**: ~34 chips = R$510-680 (custo único)

## Limites de Segurança
- **Por número**: máximo 15 mensagens/minuto (rate limit do pool)
- **Por número**: máximo 150 mensagens/dia (warmup completo)
- **Global (primário)**: máximo 50 mensagens/minuto
- **Retry**: 3 tentativas com backoff exponencial (1s, 2s, 4s)

## Riscos e Mitigações
| Risco | Mitigação |
|-------|-----------|
| Ban do WhatsApp | Warmup gradual + limites conservadores |
| Número desconecta | Auto-reconnect + fallback para outros números |
| Todos os números caem | Fallback para número primário |
| Cache de mapeamento desatualizado | TTL de 10 minutos + fallback para índice 0 |
