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
| `BREVO_API_KEY` | a chave de API do Brevo (começa por `xkeysib-…`) | Só se alguém quiser **códigos por email**. Sem isto, tudo o resto funciona. |

---

## Parte 3 — Publicar as 3 funções do servidor

Para **cada** uma das três: **Edge Functions** → **Deploy a new function** → **Via Editor**:

| Nome da função (exatamente assim) | Ficheiro para copiar e colar |
|---|---|
| `email-code` | `supabase/functions/email-code/index.ts` |
| `tmdb` | `supabase/functions/tmdb/index.ts` |
| `keepalive` | `supabase/functions/keepalive/index.ts` |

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

## Como funciona

- **Listas:** qualquer um cria as que quiser. 🔒 privada = só tu vês. 👥 partilhada = os dois veem e mexem.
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
| Perdi o telemóvel com a app autenticadora | Supabase → Authentication → Users → a conta → **MFA factors** → apaga o fator. Entras só com a password e voltas a ligar. |
| Não chega o código por email | Vê o spam; confirma o `BREVO_API_KEY` e que o remetente `filmes.fpu@gmail.com` está verificado no Brevo; usa a app autenticadora |
| Novidades/pesquisa dão erro | Confirma o `TMDB_TOKEN` nos Secrets e que a função `tmdb` tem "Verify JWT" desligado |
| O Supabase mandou email a dizer que vai pausar | Abre o projeto no Supabase (ou usa a app) — fica ativo outra vez |
| Alguém esqueceu a password | Usa `supabase/04-repor-password.sql` (instruções dentro). **Não apagues a conta** — apagava as listas dessa pessoa. |
