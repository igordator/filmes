# 🎬 Filmes — Guia de instalação

Demora cerca de 30 minutos e faz-se uma vez só. Segue pela ordem.

> 🔒 **Regra de ouro:** a *secret key*, a *service_role*, o token da TMDB, a chave do Brevo e as passwords
> vão **só** para os sítios indicados no Supabase. Nunca para o GitHub nem para mensagens.

---

## Parte 1 — Supabase: contas e segurança

### 1.1 Fechar os registos (ninguém cria conta sozinho)
Supabase → **Authentication** → **Sign In / Providers** → **Email**:
- **Allow new users to sign up** → ❌ **desligado**
- Deixa o provider *Email* ligado → **Save**

### 1.2 Criar as duas contas
**Authentication** → **Users** → **Add user** → **Create new user**:
- **Email:** podes usar um email verdadeiro **ou só um nome de utilizador**:
  - só nome → escreve `nome@filmes.local` (ex.: `francisco@filmes.local`). Na app, entra só com **`francisco`**.
  - email verdadeiro → só é preciso se essa pessoa quiser receber códigos de segurança por email.
- **Password:** uma password forte (mínimo 10 caracteres — sem verificação em 2 passos, é ela que vos protege)
- ✅ **Auto Confirm User**
- Repete para a conta da tua namorada (fica só no teu Supabase, nunca no código da app)

💡 Dá-lhe a password dela em pessoa. Ela muda-a depois em ⚙️ Definições.

### 1.3 Criar a base de dados
**SQL Editor** → **New query** → abre `supabase/01-base-de-dados.sql`, copia **tudo**, cola e carrega em **Run**.
Tem de aparecer *Success*.

### 1.4 Dar acesso às contas
**New query** → cola `supabase/02-membros.sql` → **Run**.
Em baixo tem de aparecer a lista com os dois emails.

### 1.5 Confirmar a app autenticadora
**Authentication** → **Multi-Factor** (ou *MFA*): confirma que **TOTP / App Authenticator** está **ativo** (normalmente já está).

---

## Parte 2 — Guardar as chaves secretas no Supabase

**Edge Functions** → **Secrets** (ou *Manage secrets*):

| Nome (exatamente assim) | Valor | Obrigatório? |
|---|---|---|
| `TMDB_TOKEN` | o **API Read Access Token** da TMDB (o comprido, começa por `eyJ…`) | ✅ Sim |
| `MDBLIST_KEY` | a **API key** do MDBList (mdblist.com → entrar → Preferences → API Access) — dá as notas Tomatometer e Popcornmeter do Rotten Tomatoes | Não (sem ela, as notas não aparecem) |
| `BREVO_API_KEY` | a chave de API do Brevo (começa por `xkeysib-…`) | Só se alguém quiser **códigos por email**. Sem isto, tudo o resto funciona. |

---

## Parte 3 — Publicar as funções do servidor

Para **cada** uma das três: **Edge Functions** → **Deploy a new function** → **Via Editor**:

| Nome da função (exatamente assim) | Ficheiro para copiar e colar |
|---|---|
| `email-code` | `supabase/functions/email-code/index.ts` |
| `tmdb` | `supabase/functions/tmdb/index.ts` |
| `keepalive` | `supabase/functions/keepalive/index.ts` |
| `signup` | `supabase/functions/signup/index.ts` — para pessoas novas criarem conta com **convite** |
| `login` | `supabase/functions/login/index.ts` — entrada segura (bloqueia depois de 10 passwords erradas) |

1. Escreve o nome, apaga o código de exemplo, cola o ficheiro todo → **Deploy function**.
2. Depois de publicada, abre a função → **Details** / **Settings** → desliga
   **"Verify JWT" / "Enforce JWT verification"** → **Save**.
   (Faz isto nas três. As funções verificam a sessão sozinhas, de forma mais rigorosa.)

### 3.1 Tarefa semanal (mantém o Brevo vivo — só se usares o Brevo)
**SQL Editor** → **New query** → cola `supabase/03-manter-ativo.sql` → **Run**.
Se der erro a falar de `pg_cron` ou `pg_net`: vai a **Database** → **Extensions**, ativa **pg_cron** e **pg_net**, e corre outra vez.

---

## Parte 4 — Pôr a app online (GitHub Pages, grátis)

1. Em github.com → **New repository** → nome: **`filmes`** → **Public** → **Create repository**.
2. Clica em **uploading an existing file** e arrasta para lá **todo o conteúdo desta pasta**
   (`index.html`, `app.js`, `styles.css`, `config.js`, `sw.js`, `manifest.webmanifest` e as pastas `icons`, `vendor` e `supabase`).
   → **Commit changes**.
3. **Settings** → **Pages** → *Source*: **Deploy from a branch** → *Branch*: **main** e **/ (root)** → **Save**.
4. Espera 1–2 minutos. A app fica em: **https://igordator.github.io/filmes/**

> O repositório é público, mas **não tem nada secreto**: só o endereço do Supabase e a *publishable key*, que são públicos por natureza.
> A proteção está nas regras da base de dados, que só deixam entrar as vossas duas contas (e pedem o código a quem tiver a verificação em 2 passos ligada).

---

## Parte 5 — Instalar e primeiro uso

**No PC (Chrome ou Edge):** abre o endereço → ícone de instalar na barra de endereço → **Instalar**.
**No iPhone (Safari):** abre o endereço → botão **Partilhar** → **Adicionar ao ecrã principal**.
**No Android (Chrome):** abre o endereço → **⋮** (canto superior direito) → **Instalar app** (ou "Adicionar ao ecrã principal").

Primeira entrada:
1. Nome de utilizador (ou email) + password.
2. Escreve o teu nome e cria a primeira lista (ex.: "Nós dois") e **partilha-a** com a outra pessoa.
   (Ela só aparece na lista de partilha depois de entrar na app pela primeira vez.)
3. **Opcional** — ⚙️ **Definições** → **Verificação em 2 passos**. Cada um escolhe:
   - 📱 **App autenticadora** (recomendado): lê o QR com o iPhone (app *Palavras-passe*) ou Google/Microsoft Authenticator.
   - 📧 **Código por email**: só para contas com email verdadeiro (precisa do Brevo configurado).
   - ou nenhuma → entras só com a password.
   💡 Se ligares, configura em 2 dispositivos (ou app + email) para nunca ficares trancado fora.

---


## 🔒 Bloqueio depois de 10 passwords erradas

- 10 passwords erradas em 15 min → a conta fica **bloqueada 15 min** (se voltar a acontecer no mesmo dia: 30 min, 1 h… até 24 h).
- 30 falhas a partir da mesma ligação → essa ligação fica bloqueada 1 h.
- Aparece um aviso na 📜 Atividade de segurança da conta.

Para ninguém conseguir contornar o contador (falando diretamente com o Supabase), liga esta regra **por esta ordem**:
1. Corre o `01-base-de-dados.sql` novo e publica a função **`login`** (com "Verify JWT" desligado).
2. Carrega a app nova para o GitHub e confirma que consegues entrar.
3. Só depois: Supabase → **Authentication** → **Hooks** → **Custom Access Token** → **Postgres** →
   schema **public** → função **hook_access_token** → **Enable / Save**.

⚠️ Se depois disto ninguém conseguir entrar: desliga o hook no mesmo sítio (volta tudo a funcionar) e diz-me o erro.
💡 Recomendado: **Authentication** → **Rate Limits** → sobe "Sign-ins" para 150 por 5 min (todas as entradas passam agora pelo servidor da função).

## 👑 Convidar mais pessoas

1. Torna-te administrador: **SQL Editor** → cola `supabase/06-admin.sql` → **Run** (uma vez só).
2. Publica a função **`signup`** (Parte 3) e desliga-lhe o "Verify JWT".
3. Na app → ⚙️ **Definições** → **👑 Administração** → **Criar convite** → **Copiar mensagem** e envia à pessoa.
4. A pessoa abre a app → **🎟️ Tenho um convite** → escreve o código, o nome, um nome de utilizador e uma password forte.

- Cada código serve **uma vez** e expira em **7 dias**. Podes cancelar convites e tirar pessoas da app no mesmo sítio.
- Ninguém vê a lista de todas as pessoas da app (só tu, o administrador).
- Não pode haver dois nomes de utilizador iguais nem dois nomes iguais (ex.: «Rui» e «rui»).
- Para partilhar uma lista: ✏️ na lista → escreve o **nome de utilizador** da pessoa → **Partilhar**.
  A pessoa recebe um convite e **só vê a lista depois de aceitar**.

## 🛡️ Dispositivos aprovados (segurança extra)

Saber o nome de utilizador e a password **não chega** para entrar:
- O **primeiro** dispositivo onde cada conta entra fica aprovado automaticamente.
- Num dispositivo **novo**, a app fica à espera e mostra um **código**. No dispositivo já aprovado aparece
  "🛡️ Alguém está a tentar entrar na tua conta — Foste tu?" com o mesmo código → **Aprovar** ou **Bloquear**.
- Se tiveres a verificação em 2 passos ligada, entrar com o código também aprova o dispositivo.
- **🔑 Código de emparelhamento:** num dispositivo aprovado, ⚙️ Definições → Dispositivos → **Adicionar dispositivo**.
  No dispositivo novo, no ecrã de espera, toca em «Tenho um código de emparelhamento». Entra na hora, mesmo que alguém esteja a fazer spam.
- **⛔ "Não fui eu"** bloqueia esse dispositivo e a ligação dele durante 24 h (a tua conta continua aberta aos teus dispositivos).
  Recusaste um teu por engano? Definições → Dispositivos → **Limpar bloqueios**.
- Em ⚙️ Definições → **Dispositivos com acesso** vês todos e podes tirar o acesso a qualquer um (fica bloqueado na hora).
- Perdeste todos os dispositivos? Corre `supabase/05-repor-dispositivos.sql` (troca o email) e entra logo a seguir.

💡 Entra primeiro no dispositivo que usas mais (ex.: o PC). Depois aprova o iPhone a partir dele.

## Como funciona

- **Listas:** qualquer um cria as que quiser. 🔒 privada = só tu vês. 👥 partilhada = todos os membros veem e mexem (depois de aceitarem o convite).
- **📜 Atividade de segurança** (Definições): novos dispositivos, tentativas de entrada, bloqueios, convites e partilhas.
- **Online:** numa lista partilhada, o que um muda aparece logo ao outro — mesmo que o outro esteja desligado (vê quando abrir).
- **Offline:** a app abre e funciona sem internet. O que mudares fica guardado no dispositivo:
  - lista privada → é aplicado assim que voltares a ter internet;
  - lista partilhada → vai para 🗳️ **Votações**: cada alteração precisa do ✅ dos dois; basta um ❌ para ser rejeitada.
  - estrelas e notas pessoais são só tuas, por isso sincronizam sem votação.
- **Novidades:** filmes em cartaz e estreias em Portugal, com descrição e géneros da TMDB, atualizados sozinhos. Os novos aparecem com a etiqueta **NOVO**.

## Se algo correr mal

| Problema | Solução |
|---|---|
| "Esta conta não tem acesso" | Corre outra vez `02-membros.sql` |
| "Entra através da app Filmes" ao entrar | O hook está ligado mas a função `login` não está publicada (ou a app é a antiga). Publica-a / atualiza a app, ou desliga o hook |
| Conta bloqueada e és mesmo tu | Espera o tempo indicado, ou no SQL Editor: `delete from public.login_locks;` |
| Fiquei à espera de aprovação e não tenho outro dispositivo | Corre `supabase/05-repor-dispositivos.sql` com o teu email e entra logo a seguir |
| Perdi o telemóvel com a app autenticadora | Supabase → Authentication → Users → a conta → **MFA factors** → apaga o fator. Entras só com a password e voltas a ligar. |
| Não chega o código por email | Vê o spam; confirma o `BREVO_API_KEY` e que o remetente `filmes.fpu@gmail.com` está verificado no Brevo; usa a app autenticadora |
| Novidades/pesquisa dão erro | Confirma o `TMDB_TOKEN` nos Secrets e que a função `tmdb` tem "Verify JWT" desligado |
| O Supabase mandou email a dizer que vai pausar | Abre o projeto no Supabase (ou usa a app) — fica ativo outra vez |
| Alguém esqueceu a password | Usa `supabase/04-repor-password.sql` (instruções dentro). **Não apagues a conta** — apagava as listas dessa pessoa. |
