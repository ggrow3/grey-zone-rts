<script setup lang="ts">
// The match panel of an online game: voice controls, who is in the match, and the text chat.
import { ref, watch, nextTick, computed } from 'vue';
import type { ChatMsg } from '../../net/hub';
import type { VoiceState } from '../../net/voice';

const props = defineProps<{
  messages: ChatMsg[];
  /** who the chat is with, for the heading */
  title: string;
  /** the local player's side */
  team: number;
  /** the match has players on both sides and the local player has a teammate: chat and voice can be kept to the side */
  canChooseAudience: boolean;
  voice: VoiceState | null;
}>();
const emit = defineEmits<{
  (e: 'send', text: string, teamOnly: boolean): void;
  (e: 'mic'): void;
  (e: 'talkTo', to: 'team' | 'all'): void;
  (e: 'mute', name: string, muted: boolean): void;
}>();
const text = ref(''),
  min = ref(false),
  teamOnly = ref(props.canChooseAudience),
  input = ref<HTMLInputElement | null>(null),
  log = ref<HTMLElement | null>(null);
watch(
  () => props.messages.length,
  () =>
    nextTick(() => {
      if (log.value) log.value.scrollTop = log.value.scrollHeight;
    })
);
function send() {
  const t = text.value.trim();
  if (t) emit('send', t, props.canChooseAudience && teamOnly.value);
  text.value = '';
  input.value?.blur();
}
const micTitle = computed(() =>
  !props.voice?.supported
    ? 'This browser cannot do voice chat'
    : props.voice.micOn
      ? 'Your microphone is open. Click to close it.'
      : 'Open your microphone. The browser asks for permission the first time.'
);
const linkLabel = { connecting: 'connecting', connected: '', failed: 'no route' };
defineExpose({
  focus: () => {
    min.value = false;
    nextTick(() => input.value?.focus());
  },
});
</script>

<template>
  <div id="chatpanel" class="panel" :class="{ min }">
    <div class="head">
      {{ title }}<button type="button" @click="min = !min">{{ min ? '+' : '−' }}</button>
    </div>
    <div class="voice" v-if="voice">
      <div class="row">
        <button
          type="button"
          class="mic"
          :class="{ on: voice.micOn, speaking: voice.speaking }"
          :disabled="!voice.supported"
          :title="micTitle"
          @click="emit('mic')"
        >
          {{ voice.micOn ? 'Mic on' : 'Mic off' }}
        </button>
        <span class="seg row" v-if="canChooseAudience" title="Who hears your microphone">
          <button type="button" :class="{ on: voice.talkTo === 'team' }" @click="emit('talkTo', 'team')">My side</button
          ><button type="button" :class="{ on: voice.talkTo === 'all' }" @click="emit('talkTo', 'all')">
            Everyone
          </button>
        </span>
      </div>
      <div class="peers">
        <button
          v-for="p in voice.peers"
          :key="p.name"
          type="button"
          class="peer"
          :class="[p.team === 0 ? 'ua' : 'ru', { speaking: p.speaking && !p.muted, muted: p.muted }]"
          :title="
            p.muted ? 'You have silenced ' + p.name + '. Click to hear them again.' : 'Click to silence ' + p.name
          "
          @click="emit('mute', p.name, !p.muted)"
        >
          {{ p.name }}<small v-if="p.muted"> silenced</small
          ><small v-else-if="linkLabel[p.state]"> {{ linkLabel[p.state] }}</small>
        </button>
      </div>
      <div class="err" v-if="voice.error">{{ voice.error }}</div>
    </div>
    <div class="chat" style="flex: 1; min-height: 0">
      <div class="log" ref="log">
        <div
          v-for="(m, i) in messages"
          :key="i"
          class="m"
          :class="m.from === 'system' ? 'sys' : m.team === 0 ? 'ua' : 'ru'"
        >
          <b v-if="m.from !== 'system'">{{ m.from }}</b
          ><small v-if="m.teamOnly"> (side)</small> {{ m.text }}
        </div>
        <div v-if="!messages.length" class="dim">Press Enter to type. Be sporting.</div>
      </div>
      <form @submit.prevent="send">
        <button
          v-if="canChooseAudience"
          type="button"
          class="audience"
          :title="
            teamOnly
              ? 'Only your side reads this. Click to write to everyone.'
              : 'Everyone reads this. Click to write to your side only.'
          "
          @click="teamOnly = !teamOnly"
        >
          {{ teamOnly ? 'Side' : 'All' }}</button
        ><input
          ref="input"
          type="text"
          v-model="text"
          maxlength="400"
          :placeholder="canChooseAudience && teamOnly ? 'Message your side' : 'Message everyone in the match'"
        /><button type="submit">Send</button>
      </form>
    </div>
  </div>
</template>
