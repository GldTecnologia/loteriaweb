# Gestão de Apostas — Documentação do sistema

Registro de tudo o que foi implementado entre 28/12/2026 (commits `94f212d` → `99e3277`).
Documentos de detalhe: **ROBO_PAGAMENTO.md** (robô e OCR), **AGENDADOR.md** (agendador da conferência),
**MULTI_TENANT.md** (estudo de múltiplos clientes).

---

## 1. Visão geral

| Item | Detalhe |
|---|---|
| Stack | Next.js 16 (App Router, `proxy.ts`, `instrumentation.ts`), React 19, TypeScript, Tailwind 4, Radix UI |
| Banco | Supabase (Postgres + Auth). Cliente `anon` no navegador; cliente `service_role` só no servidor (`lib/supabase/admin.ts`) |
| WhatsApp | Baileys 7, singleton no próprio Next (`lib/whatsapp.ts`), sessão em `~/.wa-loteria-auth` |
| Produção | VPS, pasta `/loteriaweb`, pm2 `loteriaweb` (porta 3000 atrás do nginx), `https://loterias.gldtecnologia.com.br` |
| App | PWA instalável no Android e iPhone |

Tudo roda em **um processo só** (site, APIs, WhatsApp, robô, agendador, lembretes).

---

## 2. Funcionalidades

### 2.1 Robô de pagamento — bolão aberto
- Ao registrar jogos, o WhatsApp é **obrigatório** (`jogos.telefone`). No login pelo WhatsApp ele já vem preenchido e travado.
- Ao confirmar os jogos, `POST /api/cobrancas` cria a cobrança (`cobrancas`, origem `bolao`) e o robô manda no privado o valor e o PIX Copia e Cola.
- Valor do lote = `valor_cota × participantes distintos` do lote (cada participante paga 1 cota, independentemente de quantos jogos tenha).
- O QR Code usa como **txid** o `codigo_autenticacao` (sem hífens, 25 caracteres). Os bancos imprimem esse código no comprovante, e é por ele que o robô acha o lote.
- A pessoa manda o comprovante (imagem ou PDF). O robô (`lib/roboPagamento.ts`) lê com **OCR gratuito** (`lib/lerComprovante.ts`: tesseract.js + pdfjs, sem IA paga) e confere:
  - é PIX;
  - txid encontrado;
  - valor;
  - recebedor = titular da chave PIX;
  - data ≥ data do registro;
  - código E2E não usado antes.
- **Tudo confere:** cobrança e jogos ficam **pagos**, o robô responde "✅ Pagamento confirmado!" e envia o **comprovante-bilhete** (2.4).
- **Algo não confere:** a cobrança vai para `aguardando_revisao`, o robô explica o motivo, e opcionalmente avisa o admin (`WHATSAPP_ADMIN_JID`).
- O robô ignora mensagens de grupos, broadcast, newsletter e textos. Arquivos recebidos ficam em `~/.wa-loteria-comprovantes`.
- Baixa manual em **Relatórios** continua: quando o **último jogo do lote** é marcado pago, quita a cobrança e envia o bilhete (`POST /api/bilhete`).

### 2.2 Mensal — participantes e cobrança individual
- Tela **Participantes** (admin): por grupo (FAMILIA, MEU, MILIONARIOS TI, FUTUROS RICOS…) cadastra nome, WhatsApp, **cotas** (peso no rateio) e ativo/inativo.
- **Na renovação** (`lib/confAutomatico.ts`), quando o grupo tem participantes cadastrados:
  - **rateio:** `valor a pagar ÷ soma das cotas` (prêmio acumulado já descontado do total);
  - **no grupo:** continua o resumo e o PIX de sempre, e mais o aviso de que cada um recebeu no privado;
  - **cada pessoa,** no privado: a mesma imagem de renovação, com a parte dela e um QR com txid próprio, mais o pedido do comprovante (`lib/cobrancaMensal.ts`).
- Sem participantes cadastrados, nada muda (regra antiga, só no grupo).
- O robô dá baixa pelo txid individual. Se a pessoa pagou pelo QR do grupo, aprova quando o remetente tem **uma única** cobrança mensal pendente com aquele valor e o comprovante tem E2E. Caso contrário, vai para revisão.
- **Controle de Pagamento** (mesma tela), por ciclo:
  - pagos / pendentes / atrasados e total recebido;
  - ações: reenviar (texto normal), cobrar atraso (texto de atraso), marcar pago, voltar a pendente, cancelar;
  - cancelar tira a cobrança do índice único, permitindo gerar outra no mesmo ciclo.
- **Enviar cobrança agora** (fora da renovação ou para teste): valor por cota e mensagem **🔔 normal** ou **⏰ em atraso**.

### 2.2.1 Mensagens agendadas para grupos
- Tela **Mensagens** (admin): texto, grupos (só os cadastrados em `grupo_bolao`), dias da semana (com data final opcional) **ou** datas
  específicas, e um ou mais horários (Brasília). Botões: editar, pausar, enviar agora, excluir.
- `{data}`, `{dia}` e `{hora}` no texto são trocados no momento do envio.
- O agendador chama `enviarMensagensAgendadas()` (`lib/mensagens.ts`) a cada minuto. O índice único de
  `mensagens_envios` (mensagem + grupo + horário) impede envio repetido. WhatsApp fora: tenta por 15 minutos.
- Horários anteriores à última alteração da mensagem não disparam. Tabelas: `MIGRATION_MENSAGENS.sql`.

### 2.3 Lembretes automáticos de atraso
- O agendador roda `enviarLembretesAtraso()` a cada 15 minutos.
- **Regra:** cobrança mensal **pendente** há **2+ dias** recebe "⏰ … está em atraso há N dias" com o PIX.
- **Frequência:** a cada **2 dias**, no máximo **3 vezes**, das **10h às 20h**.
- **Quem não recebe:** cobrança em revisão, paga, cancelada ou de participante inativo.
- Constantes em `LEMBRETE` (`lib/cobrancaMensal.ts`).

### 2.4 Comprovante no estilo bilhete
- `lib/gerarBilhete.ts` → `gerarImagemBilhete()`: papel de bobina serrilhado, cabeçalho na cor da modalidade, dados do concurso, dezenas em bolinhas, valor, selo **PAGO** ou **PAGAMENTO PENDENTE**, código de autenticação, QR e o aviso *"Não é bilhete oficial da CAIXA"*.
- **Por decisão:** não reproduz marca, logo nem layout da CAIXA.
- `GET /api/bilhete?codigo=<uuid>` devolve o PNG. A tela **Comprovante** do site mostra o bilhete (um por lote), e Salvar PDF e Imprimir usam essa imagem.
- Enviado no WhatsApp após a baixa automática ou a baixa manual (uma vez por lote; o controle fica em memória).

### 2.5 Conferência no mesmo estilo
- `gerarImagemResultado()` (`lib/gerarImagem.ts`) delega para `gerarImagemResultadoBilhete()`, mantendo os mesmos parâmetros.
- **Conteúdo:** sorteados (Dupla Sena separada em 1º e 2º sorteio), prêmio do dia e acumulados, aviso "PRÊMIO ACUMULOU!", premiação por faixa, ganhadores, apostas com acertos (acerto em bolinha cheia, ★ para premiado), próximo concurso.
- Mais de 20 apostas são divididas em partes ("PARTE 1/2"). O desenho antigo ficou em `gerarImagemResultadoAntigo()`.
- Modelos de exemplo: `comprovantes/modelos/` (pasta fora do git).

### 2.6 Agendador da conferência (dentro da plataforma)
- Substitui o cron do Linux. Detalhes em **AGENDADOR.md**.
- **Vários agendamentos,** cada um com dias, início, fim, intervalo e repescagem (ex.: Seg a Qui 22:30, Sex, Dom 14:00).
- **Espera o rateio oficial:** só confere quando a Caixa publica os **prêmios**, não só as dezenas. Até lá a situação é `aguardando_rateio` e o **especial não é excluído**.
- Trava contra duas conferências ao mesmo tempo. Tela **Agendador** com situação por grupo e o botão "Executar agora".

### 2.7 Data do sorteio
- `formatDate()` exibia um dia antes: `YYYY-MM-DD` era lido como meia-noite UTC, que vira o dia anterior no horário de Brasília. Agora mostra exatamente a data do banco.
- **Cadastre a data real** do sorteio.

### 2.8 Login de participante pelo WhatsApp (substitui o token)
- **Login:** abas **E-mail** (admins) e **WhatsApp** (participantes). O token de acesso foi **removido** da tela de login, de Configurações e da API.
- **Fluxo:**
  1. A pessoa informa o número.
  2. O servidor verifica se há **bolão aberto dentro do prazo de apostas**. Se não houver, responde "Apostas encerradas…" e não envia nada.
  3. O robô envia um **código de 6 dígitos**.
  4. A pessoa digita o código e cai em **Incluir Jogos**, com o WhatsApp preenchido e travado.
- **Regras do código** (`lib/acessoWhatsapp.ts`, constantes `CODIGO`):
  - vale **10 minutos** e serve para **várias entradas** dentro desse tempo;
  - se a pessoa pedir de novo com um código válido, **não gera outro**: mostra "Você já recebeu um código às HH:MM…";
  - "Não recebi — enviar um novo código" invalida o anterior e gera outro;
  - máximo de 3 códigos novos por número por hora e 5 tentativas erradas por código;
  - só o **hash** do código fica no banco.
- **Validade do acesso:** até o **prazo de apostas** do bolão (sem prazo: 12 h).
- **Prazo de apostas:** `boloes.apostas_ate`; vazio = **1 hora antes do sorteio** (`hora_sorteio`, ou 20:00 se não houver).
  - O campo "Apostas até" fica em **Novo Bolão**.
  - A tela de jogos mostra o prazo e bloqueia o registro depois dele.
  - Funções `prazoApostas()` e `apostasAbertas()` em `lib/utils.ts`.
- **Participante do WhatsApp:** vê Dashboard, Incluir Jogos e Relatórios. **Conferência** é bloqueada no `proxy.ts` (lista `SO_EMAIL`). Em Relatórios e no comprovante, o servidor devolve só os jogos cujo `telefone` é o número confirmado no login; jogos gravados sem telefone (os 192 de 31/12/2026) não aparecem para o participante.

### 2.9 App instalável (PWA)
- **Arquivos:** `app/manifest.ts`, `viewport`/`appleWebApp` em `app/layout.tsx`.
- **Ícones** em `public/`: opção "Volante" — cartela BOLÃO, gerada por script (`icon-192`, `icon-512`, `icon-maskable-512`, `apple-touch-icon`, `apple-touch-icon-precomposed`). A versão vai em `?v=2` para quebrar o cache.
- **Botão "Instalar app"** no menu (`components/InstalarApp.tsx`):
  - Android/Chrome: abre a instalação;
  - iPhone: mostra o passo a passo do Safari (Compartilhar → Adicionar à Tela de Início);
  - some quando o app já está instalado.
- Sem uso offline (precisa de internet). As atualizações chegam sem reinstalar.

### 2.10 Sortear no globo (Incluir Jogos)
- Botão **Sortear no globo**, ao lado da Surpresinha: simula o sorteio e preenche os números do jogo. As validações e a gravação continuam as mesmas.
- Usa a modalidade e a quantidade de números do **bolão aberto na tela** (Mega-Sena, Lotofácil, Quina e Dupla Sena). Na Dupla Sena, sorteia um jogo, com um globo de 50 bolas.
- O sorteio é simulado por inteiro, mas a espera do embaralhamento passa a 5× e a entrada e a saída das bolas a 1,5× (`RITMO`). Depois da carga, a câmera aproxima do globo. É simulação: não prevê resultado nem aumenta a chance de ganhar.
- **Arquivos:** `lib/simulador/globo.ts` (física), `lib/simulador/desenho.ts` (canvas), `components/SorteioGlobo.tsx` (janela).
- **Confirmado em fontes públicas:** quantidade de bolas, cor pela terminação, repositórios acima do globo com carga automática, bola só vale ao sair por completo ([regras da CAIXA](https://loterias.caixa.gov.br/Paginas/regras-sorteios.aspx)); borracha maciça, 66 g e 50 mm ([Exame](https://exame.com/invest/minhas-financas/bolinha-mais-leve-e-identidade-relevada-dos-ganhadores-caixa-desmente-os-mitos-da-mega-da-virada/)); cerca de 1 minuto de sorteio na Mega-Sena.
- **Hipótese (não encontramos publicado):** raio do globo, pás e rotação, atrito, elasticidade, saída por baixo e intervalo entre bolas. Constantes em `FISICA`.
- Ao mudar a física, repetir o teste de uniformidade: pás inteiriças, num sentido só, deixavam as bolas da última coluna saírem menos.

---

### 2.11 Visual das telas
- Azul `#005CA9`, degradê `#06254B`→`#075E9F` e dourado `#FFB52E`, definidos em `app/globals.css` (`@theme`). O logotipo da CAIXA **não** é usado (só o trevo e o nome de cada loteria, em `components/ModalidadeLogo.tsx`).
- **Navegação** (`components/Sidebar.tsx`): menu lateral no notebook (recolhe para só ícones; a escolha fica no `localStorage`, chave `menu_recolhido`), só ícones no tablet, barra inferior com gaveta no celular. A variante CSS `trilho:` vale quando o menu está só com ícones. Conta e saída ficam no cabeçalho (`components/layout/MenuConta.tsx`).
- **Peças comuns** em `components/ui/pagina.tsx`: cabeçalho de página, avisos, estado vazio, carregando, interruptor, dias da semana, identificação do bolão. Cor de cada modalidade em `lib/modalidades.ts`.
- **Tabelas:** use a classe `tabela` e `data-rotulo` em cada `<td>`; no celular cada linha vira um cartão.
- **Marca do app** (volante inclinado com confirmação): `components/LotteryLogo.tsx`, com `showText={false}` para usar só o símbolo; os PNGs ficam em `public/` e o favicon em `app/favicon.ico`. Ao trocar os PNGs, aumente o `?v=` em `app/layout.tsx` e `app/manifest.ts`.

### 2.12 Dashboard
- **Dados:** `GET /api/dashboard?modalidade=&concurso=&bolao=&situacao=` (exige login por e-mail ou cookie de participante). Resumo financeiro e status dos serviços só vão na resposta para admin. Cálculos em `lib/dashboard.ts`, tela em `components/dashboard/`, busca em `hooks/useDashboard.ts`.
- **Participante do WhatsApp:** o servidor devolve só bolões abertos, sem arrecadado nem etapa de pagamentos, e o bloco "Meus jogos" com os jogos do telefone confirmado no login (cookie assinado). Jogo gravado sem telefone não aparece.
- **Arrecadado = só o que foi pago.** Cada participante paga 1 cota por lote; se só parte dos jogos da cota estiver paga, conta proporcionalmente (igual a Relatórios).
- **Situação do concurso é calculada**, não gravada: status do bolão, prazo, resultado publicado pela CAIXA (consultado só depois do horário do sorteio, com cache) e última conferência.
- **Limites dos dados atuais:** a conferência de cada bolão só é conhecida pela *última* execução (`ultimo_resumo`) e o envio do resultado ao grupo não é registrado; nesses casos a linha do tempo mostra "Não disponível". Não existe status "cancelado".

### 2.13 Termos de participação
- `components/TermosModal.tsx`, aberto em `/jogos`. O aceite exige rolar até o fim e marcar a ciência; Esc e "Recusar e voltar" levam ao Dashboard.
- O texto fica no próprio componente (sem versão). O aceite é gravado só no `sessionStorage` (`termos_bolao_aceitos`): vale por aba, **não há registro no banco nem validação no servidor**.

### 2.14 Incluir jogos

- **Componentes** em `components/games/`: concurso, participante, volante, lista com resumo e carregamento. O fluxo da tela fica em `app/(app)/jogos/page.tsx`.
- **Layout:** a partir de 1280px a lista fica ao lado e acompanha a rolagem; abaixo disso vem depois do volante.
- **Prazo:** a tela confere a cada 10 segundos e bloqueia a inclusão quando ele vence. Não há exceção para administrador.
- **Total:** mesma regra da cobrança (`valorLote`): uma cota por participante distinto na lista, não por jogo.
- **Gravação no servidor:** `POST /api/jogos` exige login, confere prazo, quantidade por participante, dezenas, PIX e duplicidade, e grava com a `service_role`. Um envio por vez em cada bolão. Quem entrou pelo WhatsApp grava sempre com o número confirmado no login.
- **Permissão no banco:** a rota só vale como barreira depois de rodar `MIGRATION_PERMISSOES.sql` (seção 3).
- **Fontes** ficam em `app/fonts/` (Inter, Manrope e Poppins, licença OFL). Com `next/font/google` a compilação falhava de vez em quando, conforme a resposta do Google.

### 2.15 Editar bolão

- Botão **Editar** em `/boloes` (só admin) → `/boloes/[id]/editar`, com o mesmo formulário da criação (`components/boloes/BolaoForm.tsx`). Grava por `PATCH /api/boloes/[id]`.
- **Com jogos registrados** ficam travados modalidade, números por jogo, jogos por participante e valor da cota: mudariam jogos já feitos e cobranças já enviadas. O servidor também recusa.
- **Concurso e descrição** são só leitura na edição (o servidor ignora): a fila da conferência depende dos dois.
- O prazo das apostas não pode ser depois do sorteio.

---

## 3. Segurança

- **Sessão de participante assinada:** cookie `acesso` httpOnly com HMAC (`lib/acessoSessao.ts`), validado no `proxy.ts`.
  - O antigo `token_acesso_ok=1` era criado no navegador e podia ser **forjado**; foi eliminado.
  - Segredo: `ACESSO_SECRET` ou, na falta dele, `SUPABASE_SERVICE_ROLE_KEY`.
- **Sair** (botão ou 3 minutos sem uso) encerra só a sessão daquele aparelho (`scope: 'local'`). Sem isso, o Supabase derruba a conta em todos. O tempo sem uso é compartilhado entre as abas do navegador.
- **Gravação só pelo servidor:** nenhuma tela grava direto no banco. Bolões (`/api/boloes`), pagamento do jogo (`/api/jogos/[id]`), chave PIX (`/api/chave-pix`), agendamento da conferência (`/api/jogos-mensal`) e sincronização exigem admin; a conferência automática usa a `service_role`. **Tela nova que grave algo precisa de rota no servidor** (`lib/enviarApi.ts` na tela, `exigirAdmin()` na rota).
- **Permissão no banco:** `MIGRATION_PERMISSOES.sql` rodada em 31/12/2026; a chave pública não grava mais nas tabelas acima. Voltar a uma versão anterior a `db20d89` exige desfazer (comando no fim do arquivo).
- **Leitura só pelo servidor:** nenhuma tela consulta o banco direto; usa `lerApi` (`lib/enviarApi.ts`) e a rota identifica quem pede com `exigirSessao()` (`lib/sessaoServer.ts`). A chave PIX do participante nunca vai para a tela; o telefone, só para o admin e para quem registrou o jogo.
- **Permissão no banco:** `MIGRATION_LEITURA.sql` rodada em 31/12/2026; a chave pública não lê mais nenhuma tabela. Voltar a uma versão anterior a `3f05b8f` exige desfazer (comando no fim do arquivo).
- ⚠️ **Cadastro de contas aberto no Supabase** (Authentication → Sign In / Providers → "Allow new users to sign up"): qualquer pessoa cria um login por e-mail. Recomendado desligar.
- **Chave `service_role`:** só no servidor, no arquivo `/loteriaweb/.env.production.local` da VPS (chmod 600, **fora do git**).
- **Tabelas novas** (`cobrancas`, `comprovantes`, `participantes_grupo`, `codigos_acesso`, `agendador_conferencia`): RLS ligado e sem políticas públicas; só o servidor acessa.
- **Exigem login (e-mail ou WhatsApp):** `/api/cobrancas`, `/api/enviar-comprovante`, `GET /api/bilhete`. `/api/whatsapp-status` é pública e só diz se está conectado (a publicação usa).
- **APIs de admin** (`/api/participantes`, `/api/cobrancas-mensal`, `/api/agendador`, `POST /api/bilhete`, `/api/executar`, `/api/whatsapp-qr`, `/api/whatsapp-reiniciar`, `/api/whatsapp-teste`): exigem login de admin (`lib/adminServer.ts` + `NEXT_PUBLIC_ADMIN_EMAILS`).
- **Pasta `comprovantes/`** (comprovantes reais e modelos): no `.gitignore`.
- ⚠️ O `.env.local` **está versionado** no git (commit antigo). Não coloque segredos novos nele.
- ⚠️ Recomendação pendente: **trocar a senha root da VPS** e **rotacionar a chave `service_role`** do Supabase (as duas circularam em conversa).

---

## 4. Banco de dados — migrations

Rodar no **SQL Editor do Supabase**, nesta ordem. Todas podem ser executadas de novo sem problema.

| Arquivo | Cria / altera | Status |
|---|---|---|
| `MIGRATION_PAGAMENTO.sql` | `jogos.telefone`, `cobrancas`, `comprovantes` | ✅ rodada |
| `MIGRATION_AGENDADOR.sql` | `agendador_conferencia` (+ coluna `agendamentos jsonb`) | ✅ rodada |
| `MIGRATION_MENSAL.sql` | `participantes_grupo`; colunas `nome_grupo, modalidade, participante_id, ciclo_inicio, ciclo_fim` em `cobrancas` | ✅ rodada |
| `MIGRATION_ACESSO.sql` | `boloes.apostas_ate`, `codigos_acesso` | ✅ rodada |
| `MIGRATION_LEITURA.sql` | retira da chave pública o direito de ler as mesmas tabelas e fecha `tokens_acesso` (só depois de publicar as rotas de leitura) | ✅ rodada (31/12/2026) |
| `MIGRATION_PERMISSOES.sql` | retira da chave pública o direito de gravar em `jogos`, `boloes`, `chave_pix`, `jogos_mensal`, `grupo_bolao` e `apuracao_mensal` (só depois de publicar as rotas) | ✅ rodada (31/12/2026) |

Sem migration, o código degrada sem quebrar: o mensal sem participantes segue a regra antiga.

---

## 5. Variáveis de ambiente

| Variável | Onde | Para quê |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` | `.env.local` | Supabase (navegador e servidor) |
| `SUPABASE_SERVICE_ROLE_KEY` | `.env.production.local` (VPS) | Servidor: robô, cobranças, acesso, agendador |
| `ACESSO_SECRET` | opcional | Segredo da assinatura do cookie de participante |
| `NEXT_PUBLIC_ADMIN_EMAILS` | `.env.local` | E-mails de admin |
| `NEXT_PUBLIC_SITE_URL` | `.env.local` | URL pública |
| `WHATSAPP_ADMIN_JID` | opcional | Avisar o admin sobre comprovante em revisão |
| `CONFERENCIA_AGENDADOR` | opcional | `on`/`off` força o agendador (padrão: liga só em produção) |
| `SMTP_*` | `.env.local` | E-mail do comprovante |
| `WA_AUTH_PATH`, `COMPROVANTES_PATH`, `OCR_CACHE_PATH` | opcionais | Pastas da sessão do WhatsApp, dos comprovantes e do cache do OCR |

---

## 6. Telas e rotas

**Telas:**
- **Participante e admin:** Dashboard, Incluir Jogos, Comprovante, Relatórios.
- **Só login por e-mail:** Conferência (`/conferencia`), fora do menu; o acesso é pelo atalho "Conferir resultados" do Dashboard.
- **Admin:** Bolões (+ Novo e Editar, com "Apostas até"), Ag. Conferência, Agendador, Participantes, WhatsApp, Configurações (só chave PIX).

**APIs novas:**
- `cobrancas`, `cobrancas-mensal`, `participantes`, `bilhete`, `agendador`;
- `dashboard`;
- `jogos`;
- `boloes`, `boloes/[id]`, `jogos/[id]`, `jogos/verificar`, `chave-pix`, `jogos-mensal`, `conferencia`;
- `acesso/solicitar`, `acesso/verificar`, `acesso/me`, `acesso/sair`.

---

## 7. Infraestrutura (VPS)

- **Deploy:**
  1. `git pull --ff-only` em `/loteriaweb`;
  2. backup do `.next`;
  3. `npm run build` (em caso de falha: restaura o `.next` e faz `git reset` para o commit anterior);
  4. `pm2 restart loteriaweb --update-env`;
  5. checar `/login` (200) e `/api/whatsapp-status` (`conectado: true`).
- **Arquivos novos em `public/`** só passam a ser servidos depois do restart.
- **Cron:** as linhas de `api/executar` estão **comentadas** no crontab do root (a conferência roda pelo agendador interno). Backup em `/root/crontab.backup-*`.
- **nginx** (`/etc/nginx/sites-available/bolao`): removido o redirecionamento antigo `/` → `/login.html`, que dava 404 e quebrava o app no iPhone. Backup em `/root/nginx-bolao.backup-202612282226`.
- **Alterações locais antigas da VPS** guardadas em `git stash` (`vps-local-antes-robo-pagamento`). A correção do WhatsApp já foi incorporada ao repositório.
- **Dependências com versão travada:** `@napi-rs/canvas` **0.1.100** (precisa bater com a do pdfjs; outra versão derruba o servidor ao ler PDF).

---

## 8. Pendências e ideias

- Tela de **revisão de comprovantes** em `aguardando_revisao` (hoje só pelo banco ou pela baixa manual).
- **Padronização visual** das telas e ajuste para celular (estimativa de 6 a 8 dias, por etapas).
- Imagem de **renovação** no estilo bilhete (a conferência e o comprovante já estão nesse estilo).
- Bolão 22 (Mega da Virada): conferir `hora_sorteio` (está 11:00, então as apostas fecham 10:00 de 01/01).
- Especial da Mega (MEU, 3100) está com status **I**; precisa ser **A** para ser conferido.
- Segurança: trocar a senha root e rotacionar a `service_role` (seção 3).
