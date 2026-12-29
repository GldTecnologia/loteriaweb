# Robô de Pagamento via WhatsApp — LoteriaWeb

> **Status (2026-12-28):** fluxo do **bolão aberto implementado** (seção 10). Mensal ainda não.

> Documento de levantamento e planejamento. Descreve **como o sistema funciona hoje** (o que foi
> encontrado no código) e **o que precisa ser criado** para o robô que recebe comprovantes PIX pelo
> WhatsApp, lê e dá baixa automática — nos **bolões abertos** e nos **jogos mensais**.
> Leia este arquivo inteiro antes de iniciar a implementação.

---

## 1. Objetivo

1. **Bolão aberto (avulso)** — o usuário cadastra os números, informa o **telefone (WhatsApp)**. Ao aparecer
   o QR Code PIX, a tela avisa que **o robô vai entrar em contato**. O robô manda mensagem no WhatsApp
   pedindo o comprovante; o usuário encaminha **imagem ou PDF**; o robô lê, confere e marca
   `status_pagamento = 'pago'`.
2. **Jogos mensais** — criar um **controle de pagamento por participante e por ciclo de renovação**.
   Após cada renovação, o robô cobra cada participante individualmente no WhatsApp, e o ciclo fica
   pendente até a pessoa enviar o comprovante e o robô conseguir lê-lo.

---

## 2. Como o sistema funciona hoje

### 2.1 Stack

| Item | Detalhe |
|---|---|
| Framework | Next.js 16.2.6 (App Router, `proxy.ts` no lugar de `middleware.ts`), React 19 |
| Banco | Supabase (Postgres) — acessado com a **anon key** tanto no client quanto no server |
| WhatsApp | Baileys 7 (`@whiskeysockets/baileys`), singleton em `global._wa` (`lib/whatsapp.ts`) |
| Inicialização WA | `instrumentation.ts` → `iniciarWhatsApp()` ao subir o servidor Node |
| Sessão WA | `~/.wa-loteria-auth` (ou `WA_AUTH_PATH`) |
| PIX | `lib/pix.ts` — gera BR Code **estático** (chave, nome, cidade, txid, valor) + CRC16 |
| E-mail | Nodemailer (`app/api/enviar-comprovante/route.ts`) |
| Imagens | `canvas` (`lib/gerarImagem.ts`) para resultado e renovação |

### 2.2 Fluxo do bolão aberto (hoje)

1. `app/(app)/jogos/page.tsx` — usuário informa **nome + sobrenome** e **chave PIX do participante**
   (para receber prêmio), escolhe números, adiciona à lista (staging) e confirma.
2. `confirmarTodos()` insere em `jogos` com:
   - `bolao_id`, `participante`, `sequencia`, `aposta`, `chave_pix`
   - `codigo_autenticacao` **único por lote** (todos os jogos do mesmo envio compartilham o mesmo UUID)
   - `status_pagamento = 'pendente'`
3. Redireciona para `app/(app)/comprovante/[id]/page.tsx`, que mostra `components/QRCodePIX.tsx`.
4. QR Code: `new Pix(chave, "Auth:<16 chars>", nome, cidade, txid=<25 chars do auth>, valor=bolao.valor_cota)`.
   - ⚠️ O valor é **uma cota**, não `valor_cota × quantidade de jogos` do lote.
5. Texto atual na tela: *"Após o pagamento, o administrador confirmará sua participação."*
6. Baixa hoje é **manual**: `app/(app)/relatorios/page.tsx` → `alterarPagamento(id, 'pago' | 'pendente')`,
   **por jogo** (não por lote).

**Não existe hoje:** campo de telefone do participante, vínculo jogo ↔ WhatsApp, valor total do lote.

### 2.3 Fluxo dos jogos mensais (hoje)

1. `app/(app)/jogos-mensal/page.tsx` (admin) seleciona jogos de `jogos` e insere em `jogos_mensal`
   com `nome_grupo`, `apostas`, `qtd_teimosinha`, `concurso_inicio/fim/ultimo`, `valor_aposta`,
   `dias_sorteio`, `especial`, `status='A'`, `apostador`.
2. `GET /api/executar` → `processarConferencia()` (`lib/confAutomatico.ts`). Não há cron interno:
   precisa ser chamado por agendador externo.
3. Para cada `modalidade + nome_grupo` (cfg = row com `status='A'`), confere o resultado na API da Caixa,
   envia imagem do resultado ao **grupo** (`grupo_bolao.whatsapp_jid`), grava prêmios em `apuracao_mensal`.
4. **Renovação** — quando `proxConcurso === concurso_fim`:
   - `valorRenov = jogosAtivos × valor_aposta × qtd_teimosinha`
   - `valorPagar = valorRenov − acumuladoAtualizado` (prêmios abatem)
   - `valorRateio = valorPagar / participantes` (`grupo_bolao.participantes` — nome/contagem)
   - Envia imagem de renovação + QR PIX (`txid='***'`, descrição `Renovacao Bolao`) **no grupo**
   - Avança `concurso_inicio/fim`, zera `concurso_ultimo`, apaga `apuracao_mensal` do grupo.

**Não existe hoje:** controle de quem pagou cada renovação, telefone individual dos participantes,
cobrança individual, identificador único por cobrança (txid é `***`).

### 2.4 WhatsApp (hoje)

- `messages.upsert` apenas **loga** mensagens recebidas (nome + JID). É aqui que o robô vai "ouvir".
- Funções de envio: `enviarMensagem(jid, texto)`, `enviarImagemBuffer(jid, buffer, caption)`.
- Não há download de mídia recebida (`downloadMediaMessage` do Baileys ainda não é usado).

---

## 3. Pontos de atenção encontrados

| # | Problema | Impacto | Sugestão |
|---|---|---|---|
| 1 | **`.env.local` está versionado no git** (commit `5fbe53a`), apesar do `.gitignore` | Chaves Supabase/SMTP expostas no histórico | `git rm --cached .env.local`, rotacionar SMTP_PASS e chaves |
| 2 | RLS de `jogos` com `update using (true)` + anon key | Qualquer pessoa com a anon key consegue marcar jogo como pago pelo navegador | Baixa feita só no servidor com **service role key**; restringir update de `status_pagamento` |
| 3 | Regra (dashboard): cada **participante** paga 1 cota, independente do nº de jogos. O QR cobrava 1 cota mesmo com lote de vários participantes | Lote com 2+ participantes cobrava a menos | ✅ Corrigido: `valorLote = valor_cota × participantes distintos do lote` (`lib/utils.ts`) |
| 4 | Baixa manual é por jogo, mas o pagamento é por lote | Admin precisa clicar jogo a jogo | Baixa por `codigo_autenticacao` |
| 5 | Renovação mensal usa `txid='***'` e cobra o grupo, não a pessoa | Impossível saber quem pagou | Cobrança individual com identificador próprio |
| 6 | Baileys 7 usa **LID** (`xxx@lid`) para muitos contatos | Mensagem recebida pode não vir com `55DDDNUMERO@s.whatsapp.net` → robô não acha o participante | Resolver JID com `sock.onWhatsApp()` no cadastro, guardar `wa_jid` e mapear LID↔telefone (`msg.key.senderPn`/`participantPn` quando disponível) |
| 7 | `/api/*` é público no `proxy.ts` | Endpoints novos de baixa ficariam abertos | Proteger rotas administrativas novas (checar sessão/admin) |

---

## 4. Como ler o comprovante

### 4.0 Decisão (2026-12-28): leitura GRATUITA, sem IA paga

O usuário não quer pagar IA. A leitura será feita com ferramentas gratuitas:

| Entrada | Ferramenta (Node, recomendado) | Equivalente em Python (se precisar mais precisão) |
|---|---|---|
| PDF com texto (maioria dos bancos) | `pdf-parse` — extrai texto direto, 100% preciso | `pdfplumber` |
| PDF escaneado / imagem (print) | `tesseract.js` com idioma `por` + pré-processamento (`canvas`: escala 2x, escala de cinza, contraste) | `EasyOCR` / `PaddleOCR` em microserviço (ex.: FastAPI) |

Começar no Node (mesmo processo do Baileys, sem segundo servidor). Se a taxa de leitura dos prints
ficar baixa, trocar só a etapa de OCR por um microserviço Python — o resto do fluxo não muda.

**Extração por regras (regex) sobre o texto lido:**

| Campo | Regra |
|---|---|
| ID da transação (E2E) | `/E\d{8}\d{12}[A-Za-z0-9]{11}/` (32 caracteres) — também testar removendo espaços/quebras, OCR costuma quebrar |
| Valor | `/R\$\s*([\d.]+,\d{2})/` — se houver mais de um, preferir o próximo a "valor" |
| Data/hora | `/(\d{2}\/\d{2}\/\d{4})(?:\D{1,10}(\d{2}:\d{2}))?/` e formatos por extenso ("28 dez 2026") |
| Destinatário | Procurar o nome da `chave_pix.nome` no texto (comparação sem acento, tolerante a erro de OCR) e/ou a própria chave |
| É PIX? | Texto contém "pix" e pelo menos valor + (E2E ou destinatário) |

### 4.0.1 Descoberta: o txid do nosso QR aparece no comprovante

O QR do bolão já leva `txid = codigo_autenticacao sem hífens (25 chars)` e descrição `Auth:<16 chars>`.
Os bancos imprimem isso no comprovante, então **o comprovante aponta direto para o lote pago**,
mesmo que venha de outro número de WhatsApp:

| Banco | Onde aparece |
|---|---|
| RecargaPay | "Identificador" (25) + "Descrição: Auth …" (16) |
| Banco do Brasil | "Auth:…" (16) + "Cód.Produto" (25) |
| Nubank | "Identificador" (25) + "Descrição do pagamento original: Auth:…" |
| Caixa | "Identificador" (25) |

Consequências:
- **Casamento principal = txid**; telefone/WhatsApp vira só canal de resposta.
- Txid é único por cobrança → um comprovante só consegue quitar **uma** cobrança (anti-reuso natural).
  E2E continua sendo gravado (índice único) quando legível, como segunda barreira.
- **Mensal precisa de txid próprio por cobrança** (hoje a renovação usa `***`).
- Sem txid encontrado → casa por telefone + valor e manda para **revisão**, nunca aprova sozinho.

### 4.0.2 Teste real (2026-12-28) — 4 comprovantes da pasta `comprovantes/`

Protótipo: tesseract.js 6 (`por`) + pdfjs-dist 5 + @napi-rs/canvas, regras acima.

| Arquivo | Valor | Data | E2E | Txid casado | Recebedor |
|---|---|---|---|---|---|
| RecargaPay (jpeg) | ✅ 18,00 | ✅ | ✅ | ✅ exato | ✅ |
| Banco do Brasil (jpeg) | ✅ 36,00 | ✅ | ✅ | ✅ exato | ✅ (nome abreviado) |
| Nubank (jpeg) | ✅ 36,00 | ✅ | ✅ | ✅ exato | ✅ |
| Caixa (PDF **sem texto**, só imagem) | ✅ 36,00 | ✅ | ❌ cortado pelo próprio banco | ✅ 2 erros de OCR | ✅ |

- Tempo: ~0,8 s por imagem, ~2 s por PDF.
- Teste negativo: contra 500 txids aleatórios, **nenhum** comprovante casou (zero falso positivo).

Ajustes que foram necessários e devem ir para `lib/lerComprovante.ts`:
1. PDF: tentar texto embutido; se vazio, renderizar a página em **escala 2** e fazer OCR.
2. Imagem alta (> ~2100 px): OCR em **fatias de 1400 px com 120 px de sobreposição**
   (senão o Tesseract pula linhas — aconteceu no PDF da Caixa).
3. Data aceita "15jun. 2026" (sem espaço).
4. E2E: aceitar `O` no lugar de `0` nos 21 primeiros chars e `/`/`|` no lugar de `l` nos 11 finais.
5. Candidatos a txid: normalizar `O→0`, `S→5`, `I/L→1` e comparar com **Levenshtein**:
   txid completo (25) até 4 erros; prefixo `Auth` (16) até 2 erros. Comparar só contra cobranças pendentes.

Expectativa: PDFs e prints nítidos aprovam automático; prints cortados/tortos/fotos de tela caem em revisão.

### 4.1 Opção descartada (paga) — leitura com IA (visão)

O comprovante chega como **imagem** (print do app do banco) ou **PDF**. Cada banco tem um layout
diferente, então regex/OCR puro é frágil. Usar um modelo com visão (ex.: Claude, que aceita imagem e
PDF diretamente) pedindo um **JSON estruturado**:

```json
{
  "e_comprovante_pix": true,
  "valor": 9.00,
  "data_hora": "2026-12-28T14:32:00-03:00",
  "id_transacao": "E12345678202612281432abcdef12345",
  "destinatario_nome": "FULANO DE TAL",
  "destinatario_chave": "fulano@email.com",
  "pagador_nome": "CICLANO SILVA",
  "descricao": "Auth:ABCD1234EF567890",
  "confianca": 0.95
}
```

Precisa de nova variável `ANTHROPIC_API_KEY` (ou equivalente). Custo por comprovante é baixo.

### 4.2 Regras de validação para dar baixa automática

Só marca como pago se **todas** passarem; caso contrário vai para **revisão manual** (não rejeita):

1. `e_comprovante_pix = true` e `confianca ≥ 0.8`
2. **Valor** = valor esperado da cobrança (tolerância R$ 0,01)
3. **Destinatário** confere com `chave_pix` cadastrada (nome e/ou chave)
4. **Data** ≥ data de criação da cobrança
5. **`id_transacao` (E2E ID) nunca usado antes** → anti-reuso do mesmo comprovante (índice único)
6. Remetente do WhatsApp tem **cobrança pendente** (se tiver mais de uma, casa pelo valor)

### 4.3 Alternativa mais robusta (para avaliar)

PIX **dinâmico** via PSP (Mercado Pago, Efí/Gerencianet, Asaas, etc.) com **webhook**: o pagamento
é confirmado pelo banco, sem depender de leitura de comprovante nem de fraude por imagem editada.
O robô de comprovante pode ficar como fallback. Leitura de comprovante **não prova** que o dinheiro
caiu — uma imagem editada pode passar. Por isso a fila de revisão e a conferência com o extrato
continuam importantes.

---

## 5. Modelo de dados proposto

### 5.1 Telefone do participante

```sql
-- Jogos avulsos (bolão aberto)
alter table public.jogos add column if not exists telefone text;      -- 5511999999999
alter table public.jogos add column if not exists wa_jid  text;       -- resolvido via onWhatsApp

-- Participantes dos mensais (hoje só existe o nome em jogos_mensal.apostador)
create table public.participantes_mensal (
  id          bigint generated by default as identity primary key,
  nome_grupo  text not null,
  modalidade  text not null,
  nome        text not null,
  telefone    text not null,
  wa_jid      text,
  ativo       boolean not null default true,
  created_at  timestamptz not null default now(),
  unique (modalidade, nome_grupo, telefone)
);
```

### 5.2 Cobranças (tabela única para os dois fluxos)

```sql
create table public.cobrancas (
  id                  uuid primary key default gen_random_uuid(),
  origem              text not null check (origem in ('bolao','mensal')),
  -- bolão: lote identificado pelo codigo_autenticacao dos jogos
  codigo_autenticacao uuid,
  bolao_id            bigint references public.boloes(id) on delete set null,
  -- mensal: participante + ciclo
  participante_mensal_id bigint references public.participantes_mensal(id) on delete set null,
  ciclo_concurso_inicio  int,
  ciclo_concurso_fim     int,
  participante        text not null,
  telefone            text not null,
  wa_jid              text,
  valor               numeric(10,2) not null,
  txid                text,                       -- vai no QR para identificar
  status              text not null default 'pendente'
                        check (status in ('pendente','aguardando_revisao','pago','cancelado')),
  mensagens_enviadas  int not null default 0,
  ultima_cobranca_em  timestamptz,
  pago_em             timestamptz,
  created_at          timestamptz not null default now()
);
create index on public.cobrancas (telefone, status);
create index on public.cobrancas (wa_jid, status);
```

### 5.3 Comprovantes recebidos (auditoria + anti-reuso)

```sql
create table public.comprovantes (
  id              uuid primary key default gen_random_uuid(),
  cobranca_id     uuid references public.cobrancas(id) on delete set null,
  wa_jid          text not null,
  telefone        text,
  tipo_arquivo    text,              -- image/jpeg, application/pdf
  arquivo_path    text,              -- Supabase Storage (bucket privado 'comprovantes')
  dados_extraidos jsonb,             -- JSON retornado pela leitura
  id_transacao    text unique,       -- E2E ID: impede reutilizar o mesmo comprovante
  valor_lido      numeric(10,2),
  resultado       text check (resultado in ('aprovado','revisao','rejeitado')),
  motivo          text,
  created_at      timestamptz not null default now()
);
```

Ao aprovar uma cobrança de **bolão**: `update jogos set status_pagamento='pago' where codigo_autenticacao = ?`.
Ao aprovar uma de **mensal**: `cobrancas.status='pago'` (o mensal passa a ter controle próprio).

---

## 6. Fluxos propostos

### 6.1 Bolão aberto

```
[Tela jogos] nome + chave PIX + TELEFONE (novo, obrigatório, validado)
      │ confirmarTodos()
      ▼
POST /api/cobrancas (server, service role)
  - insere jogos (telefone, wa_jid)
  - cria cobranca(origem='bolao', valor = valor_cota × nº de jogos, txid = auth)
  - robô envia no WhatsApp:
      "Olá FULANO! Recebemos seus N jogos da Mega-Sena #2900.
       Valor: R$ 18,00. Assim que pagar, envie o COMPROVANTE (foto ou PDF) aqui."
      ▼
[Tela comprovante] QR PIX com valor total
  + aviso: "📲 Nosso robô vai te chamar no WhatsApp (11) 9xxxx-xxxx.
            Após pagar, encaminhe o comprovante por lá."
      ▼
Usuário envia imagem/PDF no WhatsApp
      ▼
messages.upsert → processarComprovante()
  - baixa mídia (downloadMediaMessage)
  - acha cobrança pendente pelo wa_jid/telefone
  - lê com IA → valida (seção 4.2)
  - OK      → jogos.status_pagamento='pago', responde "✅ Pagamento confirmado!"
  - dúvida  → status 'aguardando_revisao', responde "Recebido, vamos conferir"
  - inválido→ responde pedindo comprovante legível / valor correto
```

### 6.2 Jogos mensais

> **Requisitos confirmados pelo usuário (2026-12-28):**
> - Grupos como **FAMILIA**, **MEU** e **MILIONARIOS TI** têm **várias pessoas por aposta** — o custo é rateado.
> - A cobrança deve seguir a **regra de rateio de cada grupo** (valor por participante = parte dele no rateio).
> - A cobrança é **INDIVIDUAL, no privado de cada participante** — **não** no grupo do WhatsApp.
>   O resumo/resultado no grupo pode continuar, mas QR/PIX de cobrança vai só no privado.
> - Cada participante precisa de **telefone cadastrado** e de **txid próprio** por ciclo.
> - Em aberto: regra de rateio por grupo (igual entre todos? por cotas/pesos? prêmio abate de todos?).

```
Cadastro (admin): participantes_mensal com nome + telefone por grupo
      ▼
processarConferencia() — no bloco de renovação (lib/confAutomatico.ts ~linha 596)
  - continua mandando o resumo no GRUPO (como hoje)
  - NOVO: para cada participante ativo cria cobranca(origem='mensal',
          valor = valorRateio, ciclo = novo concurso_inicio..fim, txid próprio)
  - envia mensagem individual com QR + Copia e Cola e pede o comprovante
      ▼
Mesmo processamento de comprovante da 6.1
      ▼
Nova tela "Controle de Pagamento Mensal": grupo × ciclo × participante → pago / pendente / revisão
```

### 6.3 Respostas do robô

| Situação | Resposta |
|---|---|
| Texto sem cobrança pendente | Ignora (não responder a todo mundo que fala com o número) |
| Texto com cobrança pendente | Lembra valor e pede o comprovante |
| Mídia que não é comprovante | "Não consegui identificar um comprovante PIX nessa imagem…" |
| Valor diferente | "O valor lido foi R$ X, o esperado é R$ Y. Vamos conferir manualmente." → revisão |
| Comprovante repetido (E2E já usado) | "Esse comprovante já foi utilizado." → revisão |
| Aprovado | "✅ Pagamento confirmado! Boa sorte 🍀" |

---

## 7. Arquivos a criar / alterar

| Arquivo | Mudança |
|---|---|
| `MIGRATION_PAGAMENTO.sql` (novo) | Tabelas/colunas da seção 5, bucket `comprovantes`, policies |
| `lib/supabase/admin.ts` (novo) | Client com `SUPABASE_SERVICE_ROLE_KEY` (só server) |
| `lib/whatsapp.ts` | Encaminhar mensagens recebidas para o robô; helper `resolverJid(telefone)`; download de mídia |
| `lib/roboPagamento.ts` (novo) | `criarCobranca`, `enviarCobranca`, `processarComprovante`, regras de validação |
| `lib/lerComprovante.ts` (novo) | pdf-parse / tesseract.js + regex → JSON da seção 4.1 (sem IA) |
| `app/api/cobrancas/route.ts` (novo) | Cria cobrança + envia 1ª mensagem (chamado ao confirmar jogos) |
| `app/(app)/jogos/page.tsx` | Campo telefone obrigatório; chamar `/api/cobrancas` |
| `components/QRCodePIX.tsx` + `comprovante/[id]` | Valor total do lote; aviso do robô no WhatsApp |
| `lib/confAutomatico.ts` | Na renovação, gerar cobranças individuais |
| `app/(app)/pagamentos/page.tsx` (novo) | Controle de pagamento (mensal + bolão) e fila de revisão com imagem do comprovante |
| `app/(app)/jogos-mensal/...` | Cadastro de participantes com telefone |
| `components/Sidebar.tsx` | Link para "Pagamentos" |
| `.env.local` | `SUPABASE_SERVICE_ROLE_KEY` |

---

## 8. Decisões em aberto

1. **Cobrança do mensal:** enviar **uma única vez** após a renovação e só aguardar o comprovante, ou
   mandar **lembretes** (ex.: a cada 2 dias, no máximo 3) até pagar?
2. **Telefone no bolão:** obrigatório para todos ou opcional (quem não informar segue na baixa manual)?
3. ~~**Leitura:** IA de visão ou PSP?~~ **Decidido:** OCR/PDF gratuito + regex (seção 4.0).
4. **Participantes do mensal:** hoje `grupo_bolao.participantes` é só nome/contagem — cadastrar
   telefones manualmente numa tela nova ou importar de outro lugar?
5. **Comprovante com valor diferente** (pagou a mais/a menos): aprovar, revisar ou rejeitar?

---

## 9. Ordem de implementação sugerida

```
Fase 0 — Segurança
  [ ] Tirar .env.local do git e rotacionar segredos
  [ ] Service role só no servidor para operações de baixa

Fase 1 — Banco
  [ ] MIGRATION_PAGAMENTO.sql (telefone, participantes_mensal, cobrancas, comprovantes, bucket)

Fase 2 — Bolão aberto
  [ ] Campo telefone + resolução de JID
  [ ] Valor total do lote no QR
  [ ] /api/cobrancas + mensagem inicial do robô
  [ ] Aviso na tela do QR Code

Fase 3 — Robô de leitura
  [ ] Receber mídia no messages.upsert e baixar
  [ ] lerComprovante (pdf-parse + tesseract.js + regex) + validações + anti-reuso
  [ ] Baixa automática por codigo_autenticacao + respostas

Fase 4 — Mensal
  [ ] Cadastro de participantes com telefone
  [ ] Cobrança individual na renovação
  [ ] Tela "Controle de Pagamento" + fila de revisão
```

---

## 10. Implementado — bolão aberto (2026-12-28)

| Arquivo | O que faz |
|---|---|
| `MIGRATION_PAGAMENTO.sql` | `jogos.telefone`, tabelas `cobrancas` e `comprovantes` (RLS sem policies públicas) |
| `lib/supabase/admin.ts` | Client service role (só servidor) |
| `lib/utils.ts` | `txidDoCodigo`, `valorLote`, `normalizarTelefone` — usados pelo site e pelo robô |
| `lib/lerComprovante.ts` | PDF (texto ou render) / imagem → OCR tesseract.js `por` → regex → casamento por txid |
| `lib/roboPagamento.ts` | `criarCobrancaBolao` (mensagem + PIX Copia e Cola), `processarMensagemRecebida` (baixa / revisão), `darBaixa` |
| `lib/whatsapp.ts` | `messages.upsert` (type `notify`) → robô; `getSock`, `resolverJid` (`onWhatsApp`) |
| `app/api/cobrancas/route.ts` | POST `{codigo_autenticacao}` — telefone/valor lidos do banco, idempotente |
| `app/(app)/jogos/page.tsx` | Campo WhatsApp obrigatório; grava `telefone`; chama `/api/cobrancas` |
| `components/QRCodePIX.tsx`, `comprovante/[id]` | Valor do lote; aviso "o robô vai te chamar no WhatsApp" |
| `next.config.ts` | `tesseract.js`, `pdfjs-dist`, `@napi-rs/canvas` em `serverExternalPackages` |

Variáveis novas no `.env.local`:
- `SUPABASE_SERVICE_ROLE_KEY` (**obrigatória**) — Supabase → Project Settings → API → service_role
- `WHATSAPP_ADMIN_JID` (opcional) — ex. `5511999999999@s.whatsapp.net`, recebe aviso quando cair em revisão
- `OCR_CACHE_PATH`, `COMPROVANTES_PATH` (opcionais) — padrão `~/.wa-loteria-ocr` e `~/.wa-loteria-comprovantes`

Comportamento do robô:
- Ignora grupos, status, texto, áudio, figurinha. Só processa **imagem** ou **documento PDF/imagem** em conversa privada.
- Imagem que não é PIX, de quem não tem cobrança → ignora em silêncio.
- Aprovado → `cobrancas.status='pago'` + `jogos.status_pagamento='pago'` para todo o lote, responde ✅.
- Problema → `aguardando_revisao`, responde com o motivo e avisa o admin (se configurado).
  A baixa manual em Relatórios continua funcionando.
- Arquivo do comprovante salvo em `COMPROVANTES_PATH`; texto OCR e dados ficam em `comprovantes`.

⚠️ `@napi-rs/canvas` fixado em **0.1.100** (mesma versão interna do `pdfjs-dist`). Versões diferentes
causam **segfault** ao renderizar PDF. Ao atualizar `pdfjs-dist`, alinhar as duas.

Ainda falta: tela de revisão/controle de pagamentos, fluxo do mensal (seções 6.2 e 9 Fase 4),
lembretes de cobrança.

## 11. Mensal — participantes e cobrança individual (implementado)

- `MIGRATION_MENSAL.sql`: tabela `participantes_grupo` (nome_grupo, nome, telefone, **cotas**, ativo) e colunas
  `nome_grupo, modalidade, participante_id, ciclo_inicio, ciclo_fim` em `cobrancas` (único por pessoa+ciclo).
- Tela **Participantes** (admin): cadastro por grupo + Controle de Pagamento por ciclo (reenviar, marcar pago,
  voltar a pendente, cancelar) + "Enviar cobrança agora" (avulsa/teste).
- Renovação (`lib/confAutomatico.ts`): se o grupo tem participantes cadastrados, o rateio passa a ser
  `valor a pagar ÷ soma das cotas`; o grupo continua recebendo o resumo e **cada pessoa recebe no privado**
  a mesma imagem de renovação com o PIX dela (valor × cotas, txid próprio) + pedido do comprovante
  (`lib/cobrancaMensal.ts`). Sem cadastro, nada muda (regra antiga, só no grupo).
- **Lembrete de atraso** (`enviarLembretesAtraso`, a cada 15 min pelo agendador): pendente há 2+ dias recebe
  "⏰ … em atraso há N dias" a cada 2 dias, até 3 vezes, das 10h às 20h. Em revisão ou pago não recebe.
- Robô: comprovante casa pelo txid individual. Se a pessoa pagou pelo QR do grupo (sem txid), aprova quando o
  remetente tem **uma única** cobrança mensal pendente com aquele valor e o comprovante tem E2E; senão vai para revisão.

## 12. Depois da baixa e cobrança de atraso (implementado)

- Após a baixa (automática ou manual em Relatórios com o lote todo pago), o robô envia o **comprovante
  estilo bilhete** (`lib/gerarBilhete.ts`, `lib/bilheteBolao.ts`, `GET/POST /api/bilhete`).
- Envio manual e reenvio no mensal podem usar a mensagem **⏰ em atraso**; o lembrete automático usa a
  mesma mensagem (2+ dias, a cada 2 dias, até 3x, 10h–20h).
- Visão geral de tudo: **DOCUMENTACAO.md**.
