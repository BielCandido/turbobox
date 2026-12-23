# Configuração do Supabase (uma vez só)

Passo a passo para ligar o app a um projeto Supabase gratuito.

## 1. Criar o projeto

1. Em [supabase.com/dashboard](https://supabase.com/dashboard), na primeira vez aparece
   **Create an organization**. Clique em **New organization**:
   - Name: `TurboBox`
   - Type: **Personal**
   - Plan: **Free - $0/month**
   - Clique em **Create organization**.
2. Em seguida, clique em **New project** (ou ele abre direto):
   - Organization: `TurboBox`
   - Project name: `turbobox`
   - Database password: clique em **Generate a password** e **guarde num lugar seguro** (gerenciador de senhas).
   - Region: **South America (São Paulo)**
   - Clique em **Create new project**.
3. Aguarde o projeto ficar pronto (1–2 minutos).

## 2. Criar as tabelas e regras de segurança

1. No menu lateral, abra **SQL Editor** → **New query**.
2. Cole todo o conteúdo de `supabase/migrations/20261129000001_base.sql`.
3. Clique em **Run**. Deve aparecer "Success. No rows returned".
4. Repita com cada arquivo novo da pasta `supabase/migrations`, **em ordem** (pelo nome),
   uma query de cada vez:
   - `20261201000001_pacotes.sql`: pacotes, bipagem, entradas, saídas, retornos e devoluções.
   - `20261202000001_financeiro.sql`: recebido/pago, quinzenas, fechamento do dia e desfazer lançamento.
   - `20261223000001_seguranca.sql`: fecha uma consulta interna para os entregadores (este pode rodar de novo sem erro).

Cada arquivo só pode ser rodado **uma vez**. Se rodar de novo, aparece um erro dizendo que
a tabela já existe; nesse caso nada foi alterado e pode seguir.

Antes de aplicar uma migração nova, dá para testá-la no seu computador, sem mexer no
Supabase:

```powershell
npm run testar:banco
```

O teste cria um banco temporário na memória, aplica todas as migrações e confere as regras
(estoque, entregues, valores e quem pode ver o quê). Tudo precisa sair com `OK`.

## 3. Bloquear cadastro aberto

Só o administrador cria usuários. Desligue o cadastro público:

- **Authentication** → **Sign In / Providers** → desative **Allow new users to sign up**.

(Mesmo que alguém se cadastrasse, não teria perfil e não veria nada — mas é melhor fechar.)

## 4. Criar o administrador

Hoje o administrador entra com `turbobox.app7@gmail.com`. **Esse e-mail é fictício**: a caixa
de entrada não existe. O login funciona normalmente, porque o Supabase não confere se o e-mail
existe, mas **não dá para recuperar a senha por e-mail**. Guarde a senha num gerenciador de
senhas. Quando o dono do negócio assumir o app, troque para um e-mail real dele (veja
"Trocar o e-mail do administrador", abaixo).

1. **Authentication** → **Users** → **Add user** → **Create new user**.
   - E-mail: `turbobox.app7@gmail.com`
   - Senha: a senha do administrador (guarde num gerenciador de senhas).
   - Marque **Auto Confirm User**.
2. No **SQL Editor**, rode:

```sql
insert into public.perfis (id, papel, nome, login)
select id, 'admin', 'TurboboxAdmin', 'administrador'
from auth.users
where email = 'turbobox.app7@gmail.com';
```

   O editor sempre responde "Success. No rows returned" para `insert`. Para conferir se o
   perfil foi criado, rode:

```sql
select p.nome, p.login, p.papel, u.email
from public.perfis p
join auth.users u on u.id = p.id;
```

   Deve aparecer uma linha com `admin`. Se não aparecer nada, o e-mail não bateu com o usuário do item 1.

   - `nome`: aparece no topo do app.
   - `login`: identificação interna do perfil.

3. **No app, o administrador entra digitando o e-mail completo** (`turbobox.app7@gmail.com`) no campo Login.

> Entregadores são diferentes: eles são criados pelo próprio app (tela Cadastros) e entram
> digitando só o login curto (ex.: `joao`). O app completa com `@turbobox.app` por trás.
> Esse domínio também é fictício: nenhum e-mail é enviado para ele.

> **Atenção:** não configure um servidor de e-mail próprio (Custom SMTP) no Supabase enquanto
> esses endereços forem fictícios. Quem registrasse o domínio ou criasse a caixa poderia receber
> a recuperação de senha e entrar no app. Antes, troque para e-mails e domínio de verdade.

### Trocar o e-mail do administrador

Para passar o app para um e-mail real (por exemplo, o do dono do negócio), rode no
**SQL Editor**, trocando `novo@exemplo.com` pelo e-mail novo:

```sql
update auth.users
set email = 'novo@exemplo.com', email_confirmed_at = now()
where email = 'turbobox.app7@gmail.com';

update auth.identities
set identity_data = identity_data || jsonb_build_object('email', 'novo@exemplo.com')
where provider = 'email' and identity_data->>'email' = 'turbobox.app7@gmail.com';
```

A senha continua a mesma. A partir daí o administrador entra com o e-mail novo, e o
**Forgot password** passa a funcionar.

## 5. Publicar a função que cria os entregadores

A criação de login dos entregadores roda no servidor (Edge Function), porque precisa de
permissão de administrador do Auth.

No terminal, dentro da pasta do projeto:

```powershell
npx supabase login
```

Ele abre o navegador e mostra um código de verificação; cole o código no terminal.

```powershell
npx supabase functions deploy gerenciar-entregador --remote=eeyzptkmxdtkswuogsmp
```

Confirme com **Yes**. O aviso "Docker is not running" pode ser ignorado.

O `eeyzptkmxdtkswuogsmp` é o código do projeto, que aparece na URL do painel:
`supabase.com/dashboard/project/`**`eeyzptkmxdtkswuogsmp`**.

**Problemas comuns no Windows:**
- `npx` não reconhecido: feche e abra o VS Code depois de instalar o Node.
- "a execução de scripts foi desabilitada": use `npx.cmd` no lugar de `npx`, ou libere
  scripts para o seu usuário com `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned`.

## 6. Conectar o app

1. Copie `.env.example` para `.env.local`.
2. Em **Project Settings** → **API** (ou **Data API**), copie:
   - **Project URL** → `VITE_SUPABASE_URL`
   - chave **anon** / **publishable** → `VITE_SUPABASE_ANON_KEY`
3. Nunca coloque a chave `service_role` / `secret` no app.

## 7. Rodar

```powershell
npm run dev
```

Abra o endereço que aparecer (normalmente `http://localhost:5173`) e entre com o login do administrador.
