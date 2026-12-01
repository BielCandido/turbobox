import { createRouter, createWebHistory } from 'vue-router'
import { useAuthStore } from '@/stores/auth'

declare module 'vue-router' {
  interface RouteMeta {
    publica?: boolean
    papel?: 'admin' | 'entregador'
    titulo?: string
  }
}

const router = createRouter({
  history: createWebHistory(),
  routes: [
    { path: '/', redirect: '/login' },
    { path: '/login', name: 'login', component: () => import('@/views/LoginView.vue'), meta: { publica: true } },
    {
      path: '/admin',
      component: () => import('@/layouts/AdminLayout.vue'),
      meta: { papel: 'admin' },
      children: [
        { path: '', name: 'admin-inicio', component: () => import('@/views/admin/InicioView.vue'), meta: { titulo: 'Início' } },
        { path: 'estoque', name: 'admin-estoque', component: () => import('@/views/admin/EstoqueView.vue'), meta: { titulo: 'Estoque' } },
        {
          path: 'estoque/:tipo(entrada|saida|retorno|devolucao)',
          name: 'admin-operacao',
          component: () => import('@/views/admin/OperacaoView.vue'),
          meta: { titulo: 'Bipagem' },
        },
        { path: 'cadastros', name: 'admin-cadastros', component: () => import('@/views/admin/CadastrosView.vue'), meta: { titulo: 'Cadastros' } },
        { path: 'financeiro', name: 'admin-financeiro', component: () => import('@/views/admin/FinanceiroView.vue'), meta: { titulo: 'Financeiro' } },
        { path: 'dias', name: 'admin-dias', component: () => import('@/views/admin/DiasView.vue'), meta: { titulo: 'Dias' } },
      ],
    },
    {
      path: '/entregador',
      component: () => import('@/layouts/EntregadorLayout.vue'),
      meta: { papel: 'entregador' },
      children: [
        { path: '', name: 'entregador-extrato', component: () => import('@/views/entregador/ExtratoView.vue'), meta: { titulo: 'Extrato' } },
        { path: 'retorno', name: 'entregador-retorno', component: () => import('@/views/entregador/RetornoView.vue'), meta: { titulo: 'Retorno' } },
        { path: 'perfil', name: 'entregador-perfil', component: () => import('@/views/entregador/PerfilView.vue'), meta: { titulo: 'Perfil' } },
      ],
    },
    { path: '/:pathMatch(.*)*', redirect: '/' },
  ],
})

function paginaInicial(papel: string | undefined) {
  return papel === 'admin' ? { name: 'admin-inicio' } : { name: 'entregador-extrato' }
}

// As telas são escondidas por papel aqui, mas a proteção real dos dados está no banco (RLS).
router.beforeEach(async (to) => {
  const auth = useAuthStore()
  await auth.iniciar()

  if (to.meta.publica) {
    return auth.logado ? paginaInicial(auth.perfil?.papel) : true
  }
  if (!auth.logado) return { name: 'login' }

  const papelExigido = to.matched.find((r) => r.meta.papel)?.meta.papel
  if (!papelExigido || papelExigido !== auth.perfil?.papel) {
    return paginaInicial(auth.perfil?.papel)
  }
  return true
})

export default router
