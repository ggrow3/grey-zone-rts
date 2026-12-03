<script setup lang="ts">
import { useAuth } from './stores/auth';
import { useRoute, useRouter } from 'vue-router';
import { computed, onMounted } from 'vue';
import { hub } from './net/hub';
import SettingsPanel from './components/SettingsPanel.vue';
import { settingsOpen } from './game/settings';
import { syncSteam } from './game/achievements';

const auth = useAuth();
const route = useRoute();
const router = useRouter();
const inGame = computed(() => ['level', 'skirmish', 'match'].includes(String(route.name)));
onMounted(() => {
  if (auth.loggedIn) auth.refresh();
  syncSteam();
});
async function logout() {
  await hub.disconnect();
  auth.logout();
  router.push({ name: 'login' });
}
</script>

<template>
  <div id="shell">
    <nav id="nav" v-if="!inGame">
      <router-link to="/" class="brand">Grey <span>Zone</span> <small>Drone war in Ukraine</small></router-link>
      <template v-if="auth.loggedIn">
        <router-link to="/">Play</router-link>
        <router-link v-if="!auth.offline" to="/lobby">Lobby</router-link>
        <router-link v-if="!auth.offline" to="/history">Game log</router-link>
      </template>
      <router-link to="/about">About the war</router-link>
      <button type="button" class="navbtn" @click="settingsOpen = true">Settings</button>
      <template v-if="auth.loggedIn">
        <span class="spacer" />
        <span class="user" v-if="auth.offline">{{ auth.username }} <small>(offline, no account)</small></span>
        <span class="user" v-else
          >{{ auth.username }} <small>({{ auth.wins }}W / {{ auth.losses }}L)</small></span
        >
        <button type="button" @click="logout">{{ auth.offline ? 'Sign in' : 'Sign out' }}</button>
      </template>
    </nav>
    <router-view :key="$route.fullPath" />
    <SettingsPanel v-if="settingsOpen" @close="settingsOpen = false" />
  </div>
</template>
