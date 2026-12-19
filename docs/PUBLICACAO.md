# Publicar o app (Cloudflare Pages)

O app está publicado em **<https://turbobox.pages.dev>** desde 19/12/2026. É gratuito e tem
HTTPS, que é necessário para a câmera funcionar. Cada vez que você enviar um commit para o
GitHub (`git push`), o Cloudflare publica a versão nova sozinho em 1 ou 2 minutos.

Os passos abaixo só são necessários para refazer a publicação, por exemplo numa conta nova do
Cloudflare.

## 1. Criar a conta e ligar ao GitHub (uma vez só)

1. Crie uma conta em <https://dash.cloudflare.com/sign-up> (é grátis, não pede cartão).
2. Abra a criação de projeto do **Pages** direto pelo endereço
   `https://dash.cloudflare.com/<ID da conta>/pages/new/provider/github`. O ID da conta é o
   código que aparece no endereço do painel depois do login.

   > O menu **Workers & Pages → Create application** do painel agora só oferece **Workers**.
   > Não use esse caminho: o Worker precisaria de um arquivo de configuração a mais para as
   > rotas do app (`/admin/...`) funcionarem. O Pages faz isso sozinho.

3. Clique em **Connect GitHub**, autorize e instale o app **Cloudflare Workers and Pages** na
   sua conta, com **Only select repositories** → **turbobox**. Depois escolha o repositório
   **turbobox** e clique em **Begin setup**.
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
   Se aparecer "An unknown error occurred", confira em **Workers & Pages** se o projeto não
   foi criado e clique em **Save and Deploy** de novo. Na primeira publicação isso aconteceu e
   a segunda tentativa funcionou.

> O Supabase gratuito **pausa o projeto depois de 7 dias sem uso**. Quando isso acontece, o
> app não consegue entrar. Para reativar: painel do Supabase → projeto **turbobox** →
> **Resume project**. Leva uns 2 minutos e os dados continuam lá.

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
