<script setup lang="ts">
import { ref } from 'vue';
import { useRouter, useRoute } from 'vue-router';
import { useAuth } from '../stores/auth';
import { isNewPlayer } from '../game/settings';
import { LEVEL_ONE } from '../game/achievements';

const auth = useAuth();
const router = useRouter();
const route = useRoute();
const mode = ref<'login' | 'register'>('login');
const username = ref(''),
  password = ref(''),
  password2 = ref(''),
  error = ref(''),
  busy = ref(false);

function playOffline() {
  auth.playOffline();
  router.push('/');
}
/** no account needed: a first-time visitor goes straight into the first level, anyone else into a quick battle */
const newPlayer = isNewPlayer();
function playNow() {
  auth.playOffline();
  if (newPlayer) router.push({ name: 'level', params: { id: LEVEL_ONE } });
  else router.push({ name: 'skirmish', query: { side: 0, diff: 0.7, start: 'quick' } });
}

async function submit() {
  error.value = '';
  if (mode.value === 'register' && password.value !== password2.value) {
    error.value = 'Passwords do not match';
    return;
  }
  busy.value = true;
  try {
    if (mode.value === 'login') await auth.login(username.value.trim(), password.value);
    else await auth.register(username.value.trim(), password.value);
    router.push(String(route.query.next || '/'));
  } catch (e) {
    error.value = (e as Error).message;
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <div class="page" style="display: flex; align-items: center; justify-content: center">
    <div class="card" style="width: min(460px, 92vw)">
      <h1>Grey <span>Zone</span></h1>
      <div class="subtitle">Drone war in Ukraine</div>
      <p class="dim">
        A real-time strategy game of the drone war on Ukraine's northern border. Play the teaching levels, fight the
        computer as Ukraine or Russia, or match against another commander and talk to them while you do.
      </p>
      <div class="playnow">
        <button type="button" class="primary big" @click="playNow">
          {{ newPlayer ? 'Play the first level' : 'Quick battle' }}
        </button>
        <span class="dim">{{
          newPlayer ? 'No account needed: ten minutes that teach the basics.' : 'No account needed.'
        }}</span>
      </div>
      <div class="dim" style="margin-top: 14px">Or sign in for online matches and the leaderboard:</div>
      <div class="row seg" style="margin: 8px 0 14px">
        <button type="button" :class="{ on: mode === 'login' }" @click="mode = 'login'">Sign in</button>
        <button type="button" :class="{ on: mode === 'register' }" @click="mode = 'register'">Create account</button>
      </div>
      <form @submit.prevent="submit" style="display: flex; flex-direction: column; gap: 8px">
        <label
          >Username
          <input
            type="text"
            v-model="username"
            autocomplete="username"
            required
            minlength="3"
            maxlength="20"
            pattern="[A-Za-z0-9_]+"
            title="3 to 20 letters, digits, or underscores"
            style="width: 100%"
        /></label>
        <label
          >Password
          <input
            type="password"
            v-model="password"
            :autocomplete="mode === 'login' ? 'current-password' : 'new-password'"
            required
            minlength="6"
            style="width: 100%"
        /></label>
        <label v-if="mode === 'register'"
          >Repeat password
          <input
            type="password"
            v-model="password2"
            autocomplete="new-password"
            required
            minlength="6"
            style="width: 100%"
        /></label>
        <div class="err" v-if="error">{{ error }}</div>
        <button class="primary" type="submit" :disabled="busy">
          {{ mode === 'login' ? 'Sign in' : 'Create account and play' }}
        </button>
      </form>
      <div class="row" style="margin-top: 14px; align-items: center; gap: 10px">
        <span class="dim" style="flex: 1"
          >No account, or no game server running? The levels and skirmishes work without one.</span
        >
        <button type="button" @click="playOffline" title="Solo play only; progress is kept for this tab">
          Play offline
        </button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.playnow {
  display: flex;
  align-items: center;
  gap: 12px;
  flex-wrap: wrap;
  margin: 12px 0 4px;
}
</style>
