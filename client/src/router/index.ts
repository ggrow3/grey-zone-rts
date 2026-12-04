import { createRouter, createWebHistory } from 'vue-router';
import { useAuth } from '../stores/auth';
import { parseDifficulty, parseSide } from '../game/difficulty';

const router = createRouter({
  history: createWebHistory(),
  routes: [
    { path: '/', name: 'home', component: () => import('../views/HomeView.vue') },
    { path: '/login', name: 'login', component: () => import('../views/LoginView.vue'), meta: { public: true } },
    { path: '/lobby', name: 'lobby', component: () => import('../views/LobbyView.vue') },
    { path: '/history', name: 'history', component: () => import('../views/HistoryView.vue') },
    {
      path: '/about',
      name: 'about',
      component: () => import('../views/AboutView.vue'),
      meta: { public: true },
    },
    {
      path: '/play/level/:id',
      name: 'level',
      component: () => import('../views/GameView.vue'),
      props: r => ({ mode: 'level', levelId: r.params.id }),
    },
    {
      path: '/play/skirmish',
      name: 'skirmish',
      component: () => import('../views/GameView.vue'),
      props: r => ({
        mode: 'skirmish',
        side: parseSide(r.query.side),
        difficulty: parseDifficulty(r.query.diff),
        start: String(r.query.start || 'standard'),
        replay: r.query.replay === '1',
        watch: r.query.watch === '1',
        map: String(r.query.map || 'kharkiv'),
        weather: String(r.query.weather || 'changing'),
      }),
    },
    {
      path: '/match/:id',
      name: 'match',
      component: () => import('../views/GameView.vue'),
      props: r => ({ mode: 'multiplayer', matchId: r.params.id }),
    },
    { path: '/:pathMatch(.*)*', redirect: '/' },
  ],
});

router.beforeEach(to => {
  const auth = useAuth();
  if (!to.meta.public && !auth.loggedIn) return { name: 'login', query: { next: to.fullPath } };
  if (to.name === 'login' && auth.loggedIn) return { name: 'home' };
});

export default router;
