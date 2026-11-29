<script setup lang="ts">
defineProps<{ etapa: string; itens: string[] }>()
</script>

<template>
  <div class="cartao border border-dashed border-white/10">
    <p class="text-sm font-semibold text-laranja">Em construção · {{ etapa }}</p>
    <ul class="mt-2 list-disc space-y-1 pl-5 text-sm text-suave">
      <li v-for="item in itens" :key="item">{{ item }}</li>
    </ul>
  </div>
</template>
