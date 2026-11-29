<template>
  <main class="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-4 p-6">
    <img src="/logo.svg" alt="" class="h-16 w-16" />
    <h1 class="text-2xl font-bold">Falta conectar ao Supabase</h1>
    <p class="text-suave">
      Crie o arquivo <code class="rounded bg-painel px-1">.env.local</code> na raiz do projeto, copiando o
      <code class="rounded bg-painel px-1">.env.example</code>, e preencha a URL e a chave do seu projeto
      Supabase. Depois reinicie o <code class="rounded bg-painel px-1">npm run dev</code>.
    </p>
    <p class="text-sm text-suave">O passo a passo completo está em <code>docs/CONFIGURACAO.md</code>.</p>
  </main>
</template>
