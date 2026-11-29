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

## 3. Bloquear cadastro aberto

Só o administrador cria usuários. Desligue o cadastro público:

- **Authentication** → **Sign In / Providers** → desative **Allow new users to sign up**.

(Mesmo que alguém se cadastrasse, não teria perfil e não veria nada — mas é melhor fechar.)

## 4. Criar o administrador

1. **Authentication** → **Users** → **Add user** → **Create new user**.
   - E-mail: `SEULOGIN@turbobox.app` (ex.: `tio@turbobox.app`). Não precisa ser um e-mail real.
   - Senha: a senha do administrador.
   - Marque **Auto Confirm User**.
2. No **SQL Editor**, rode (trocando login e nome):

```sql
insert into public.perfis (id, papel, nome, login)
select id, 'admin', 'Nome do Tio', 'tio'
from auth.users
where email = 'tio@turbobox.app';
```

No app, ele entra digitando só `tio` no campo Login.

## 5. Publicar a função que cria os entregadores

A criação de login dos entregadores roda no servidor (Edge Function), porque precisa de
permissão de administrador do Auth.

No terminal, dentro da pasta do projeto:

```powershell
npx supabase login
```

```powershell
npx supabase link --project-ref SEU_PROJECT_REF
```

```powershell
npx supabase functions deploy gerenciar-entregador
```

O `SEU_PROJECT_REF` é o código que aparece na URL do painel:
`supabase.com/dashboard/project/`**`abcdefghijkl`**.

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
