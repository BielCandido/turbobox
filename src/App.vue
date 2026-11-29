<script setup lang="ts">
import { supabaseConfigurado } from '@/lib/supabase'
import AvisosHost from '@/components/AvisosHost.vue'
import ConfiguracaoFaltando from '@/components/ConfiguracaoFaltando.vue'
</script>

<template>
  <ConfiguracaoFaltando v-if="!supabaseConfigurado" />
  <RouterView v-else />
  <AvisosHost />
</template>
