# Publicar o app (Cloudflare Pages)

O app fica num endereço `https://….pages.dev`, gratuito, com HTTPS (necessário para a câmera
funcionar). Cada vez que você enviar um commit para o GitHub (`git push`), o Cloudflare
publica a versão nova sozinho em 1 ou 2 minutos.

## 1. Criar a conta e ligar ao GitHub (uma vez só)

1. Crie uma conta em <https://dash.cloudflare.com/sign-up> (é grátis, não pede cartão).
2. No painel: **Workers & Pages** → **Create** → aba **Pages** → **Connect to Git**.
3. Autorize o GitHub e escolha o repositório **turbobox**.
4. Em **Set up builds and deployments**, preencha:

   | Campo | Valor |
   |---|---|
   | Project name | `turbobox` (vira o endereço `turbobox.pages.dev`; se estiver ocupado, escolha outro) |
   | Production branch | `main` |
   | Framework preset | `Vue` (ou `None`) |
   | Build command | `npm run build` |
   | Build output directory | `dist` |

5. Abra **Environment variables (advanced)** e adicione as duas variáveis do `.env.local`:

   | Nome | Valor |
   |---|---|
   | `VITE_SUPABASE_URL` | o mesmo do seu `.env.local` |
   | `VITE_SUPABASE_ANON_KEY` | o mesmo do seu `.env.local` (a chave **pública**) |

   Nunca coloque aqui a chave `service_role` / `secret`.

6. Clique em **Save and Deploy**. Quando terminar, abra o endereço que aparecer.

A versão do Node usada na publicação está no arquivo `.node-version` (22).

## 2. Conferir

- Entre com o login do administrador.
- No celular, abra o endereço no **Chrome** (Android) ou **Safari** (iPhone) e teste a câmera
  numa bipagem.
- Instale na tela inicial:
  - **Android (Chrome)**: menu ⋮ → **Instalar app** (ou "Adicionar à tela inicial").
  - **iPhone (Safari)**: botão de compartilhar → **Adicionar à Tela de Início**.

## 3. Versões novas

- Basta `git push` para a `main`. O app aberto nos celulares passa a usar a versão nova na
  próxima vez que for aberto. Uma lista bipada e não confirmada não se perde nessa troca.
- Se algo der errado numa versão, em **Workers & Pages → turbobox → Deployments** dá para
  escolher uma publicação anterior e clicar em **Rollback**.

## Observações

- O arquivo `public/_headers` controla o cache: o app e o service worker nunca ficam presos
  em versão velha, e a câmera só pode ser usada pelo próprio app.
- O endereço `*.pages.dev` pode ser trocado depois por um domínio próprio
  (**Custom domains**), se um dia fizer sentido.
