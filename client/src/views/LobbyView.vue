<script setup lang="ts">
import { ref, onMounted, onUnmounted, nextTick } from 'vue';
import { useRouter } from 'vue-router';
import { hub } from '../net/hub';
import type { LobbyState, MatchInfo, ChatMsg, MatchMode, QueueStatus } from '../net/hub';
import { MATCH_MODES } from '../net/hub';
import { useAuth } from '../stores/auth';
import GameLogTable from '../components/GameLogTable.vue';

const router = useRouter();
const auth = useAuth();
const online = ref<string[]>([]),
  queueCount = ref(0),
  queues = ref<Record<string, number>>({}),
  recent = ref<LobbyState['recentGames']>([]);
const inQueue = ref(false),
  position = ref(0),
  waiting = ref(0),
  needed = ref(2),
  mode = ref<MatchMode>('1v1'),
  difficulty = ref(0.7),
  /** the Front mode or the classic start: players are matched only with those who chose the same */
  start = ref<'front' | 'standard'>('front'),
  sidePref = ref(-1),
  status = ref('connecting'),
  error = ref('');
const chat = ref<ChatMsg[]>([]),
  text = ref(''),
  logEl = ref<HTMLElement | null>(null);
const offs: (() => void)[] = [];

function push(m: ChatMsg) {
  chat.value.push(m);
  if (chat.value.length > 200) chat.value.shift();
  nextTick(() => {
    if (logEl.value) logEl.value.scrollTop = logEl.value.scrollHeight;
  });
}

onMounted(async () => {
  offs.push(
    hub.on<[LobbyState]>('LobbyState', s => {
      online.value = s.online;
      queueCount.value = s.queue;
      queues.value = s.queues || {};
      recent.value = s.recentGames || [];
    })
  );
  offs.push(hub.on<[ChatMsg]>('LobbyChat', m => push(m)));
  offs.push(
    hub.on<[QueueStatus]>('QueueStatus', q => {
      inQueue.value = q.inQueue;
      position.value = q.position;
      waiting.value = q.waiting || 0;
      needed.value = q.needed || 2;
      if (q.inQueue && q.mode) mode.value = q.mode;
    })
  );
  offs.push(
    hub.on<[MatchInfo]>('MatchFound', m => {
      inQueue.value = false;
      router.push({ name: 'match', params: { id: m.matchId } });
    })
  );
  offs.push(
    hub.on<[{ message: string }]>('Error', e => {
      error.value = e.message;
    })
  );
  offs.push(
    hub.on('$reconnecting', () => {
      status.value = 'reconnecting';
    })
  );
  offs.push(
    hub.on('$reconnected', () => {
      status.value = 'online';
    })
  );
  offs.push(
    hub.on('$closed', () => {
      status.value = 'disconnected';
    })
  );
  try {
    await hub.connect();
    status.value = 'online';
  } catch (e) {
    status.value = 'disconnected';
    error.value = 'Could not reach the server: ' + (e as Error).message;
  }
});
onUnmounted(() => {
  offs.forEach(f => f());
});

async function toggleQueue() {
  error.value = '';
  try {
    if (inQueue.value) await hub.invoke('LeaveQueue');
    else await hub.invoke('JoinQueueWith', mode.value, sidePref.value, difficulty.value, start.value);
  } catch (e) {
    error.value = (e as Error).message;
  }
}
async function send() {
  const t = text.value.trim();
  if (!t) return;
  text.value = '';
  try {
    await hub.invoke('SendLobbyChat', t);
  } catch (e) {
    error.value = (e as Error).message;
  }
}
</script>

<template>
  <div class="page">
    <div class="grid cols2" style="max-width: 1200px; margin: 0 auto; grid-template-columns: 2fr 1fr">
      <div style="display: flex; flex-direction: column; gap: 16px">
        <div class="card">
          <h2>Find a match</h2>
          <p class="dim">
            Pick a kind of match and join its queue. The match is made as soon as enough commanders are waiting, and
            sides are assigned then. In the game you can talk to the other players by microphone or by text.
          </p>
          <div class="row" style="margin: 10px 0">
            <span class="dim" style="width: 110px">Match</span>
            <span class="seg row"
              ><button
                v-for="m in MATCH_MODES"
                :key="m.key"
                type="button"
                :class="{ on: mode === m.key }"
                :title="m.blurb"
                :disabled="inQueue"
                @click="mode = m.key"
              >
                {{ m.label }}<small v-if="queues[m.key]"> · {{ queues[m.key] }} waiting</small>
              </button></span
            >
          </div>
          <div class="dim" style="font-size: 13px; margin: -4px 0 10px 110px">
            {{ MATCH_MODES.find(m => m.key === mode)?.blurb }}
          </div>
          <div class="row" style="margin: 10px 0">
            <span class="dim" style="width: 110px">Start</span>
            <span class="seg row"
              ><button type="button" :class="{ on: start === 'front' }" @click="start = 'front'" :disabled="inQueue">
                Front</button
              ><button
                type="button"
                :class="{ on: start === 'standard' }"
                @click="start = 'standard'"
                :disabled="inQueue"
              >
                Classic
              </button></span
            >
          </div>
          <div class="dim" style="font-size: 13px; margin: -4px 0 10px 110px">
            {{
              start === 'front'
                ? 'Start lean, draft doctrines, keep your roads open. Matched with players who chose Front.'
                : 'The full arsenal from the first second. Matched with players who chose Classic.'
            }}
          </div>
          <div class="row" style="margin: 10px 0" v-if="mode === 'coop'">
            <span class="dim" style="width: 110px">Computer</span>
            <span class="seg row"
              ><button type="button" :class="{ on: difficulty === 0.5 }" @click="difficulty = 0.5" :disabled="inQueue">
                Easy</button
              ><button type="button" :class="{ on: difficulty === 0.7 }" @click="difficulty = 0.7" :disabled="inQueue">
                Normal</button
              ><button type="button" :class="{ on: difficulty === 1 }" @click="difficulty = 1" :disabled="inQueue">
                Hard
              </button></span
            >
          </div>
          <div class="row" style="margin: 10px 0">
            <span class="dim" style="width: 110px">I want to play</span>
            <span class="seg row"
              ><button type="button" :class="{ on: sidePref === -1 }" @click="sidePref = -1" :disabled="inQueue">
                Either side</button
              ><button type="button" :class="{ on: sidePref === 0 }" @click="sidePref = 0" :disabled="inQueue">
                Ukraine</button
              ><button type="button" :class="{ on: sidePref === 1 }" @click="sidePref = 1" :disabled="inQueue">
                Russia
              </button></span
            >
          </div>
          <div class="row">
            <button type="button" class="primary" @click="toggleQueue" :disabled="status !== 'online'">
              {{ inQueue ? 'Leave queue' : 'Join the queue' }}
            </button>
            <span v-if="inQueue" class="warn"
              >Waiting for players: {{ waiting }} of {{ needed }} here (you are number {{ position }})</span
            >
            <span class="dim">{{ queueCount }} in queue · {{ online.length }} online · {{ status }}</span>
          </div>
          <div class="err" v-if="error">{{ error }}</div>
        </div>
        <div class="card chat" style="height: 340px; padding: 0">
          <div style="padding: 8px 12px; border-bottom: 1px solid var(--hud-edge)">
            <h2 style="margin: 0">Lobby chat</h2>
          </div>
          <div class="log" ref="logEl">
            <div v-for="(m, i) in chat" :key="i" class="m" :class="{ sys: m.from === 'system' }">
              <b v-if="m.from !== 'system'">{{ m.from }}</b> {{ m.text }}
              <small>{{ new Date(m.at).toLocaleTimeString() }}</small>
            </div>
            <div v-if="!chat.length" class="dim">Say hello.</div>
          </div>
          <form @submit.prevent="send">
            <input
              type="text"
              v-model="text"
              maxlength="400"
              placeholder="Message everyone in the lobby"
              :disabled="status !== 'online'"
            /><button type="submit" :disabled="status !== 'online'">Send</button>
          </form>
        </div>
        <div class="card">
          <h2>Recent games</h2>
          <GameLogTable :rows="recent" :me="auth.username || ''" />
        </div>
      </div>
      <div class="card">
        <h2>Online now</h2>
        <ul style="padding-left: 18px; line-height: 1.6">
          <li v-for="u in online" :key="u" :class="{ ok: u === auth.username }">{{ u }}</li>
        </ul>
        <p class="dim" v-if="!online.length">Nobody yet.</p>
      </div>
    </div>
  </div>
</template>
