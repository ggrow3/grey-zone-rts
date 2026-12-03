<script setup lang="ts">
// The Front mode's two pieces of the screen: the card tray (your doctrine, what you know of the enemy's, and when
// the next draft opens) and the draft picker, a strip of three cards at the bottom that never pauses the battle.
// Picking sends a 'draft' command; if nobody picks, the staff takes the best card when the bar runs out.
import { computed, ref } from 'vue';
import type { Controller } from '../../game/controller';
import { CARDS, DRAFT } from '../../game/data';
import { clock } from '../../game/cinema/moments';

const props = defineProps<{ ctl: Controller; tick: number }>();
const g = () => props.ctl.game;
const T = () => props.ctl.team;
const folded = ref(false);

const names = (keys: string[]) => keys.map(k => CARDS[k].name);
const tray = computed(() => {
  void props.tick;
  const f = g().front!,
    me = T(),
    E = 1 - me;
  const next = f.nextAt[me];
  return {
    mine: f.cards[me].map(k => ({ key: k, name: CARDS[k].name, known: f.revealed[me].includes(k) })),
    theirs: f.cards[E].map(k => (f.revealed[E].includes(k) ? CARDS[k].name : '?')),
    next:
      f.drafts[me] >= DRAFT.at.length
        ? 'all drafts made'
        : f.offer[me].length
          ? 'draft open'
          : 'next draft in ' + clock(next - g().gameTime) + ' (sooner if you take a new town)',
    cut: g().depots.filter(d => d.owner === me && d.cut).map(d => d.name),
  };
});
const offer = computed(() => {
  void props.tick;
  const f = g().front!,
    me = T(),
    known = f.revealed[1 - me];
  return {
    cards: f.offer[me].map(k => {
      const c = CARDS[k];
      return {
        key: k,
        name: c.name,
        blurb: c.blurb,
        beats: names(c.beats.filter(b => CARDS[b])),
        weak: Object.values(CARDS)
          .filter(o => o.beats.includes(k))
          .map(o => o.name),
        /** the enemy has a card this one beats, or one that beats it */
        good: known.some(e => c.beats.includes(e)),
        bad: known.some(e => CARDS[e].beats.includes(k)),
      };
    }),
    left: Math.max(0, f.offerLeft[me]),
    n: f.drafts[me] + 1,
  };
});
function pick(key: string) {
  props.ctl.submit({ kind: 'draft', card: key });
  folded.value = false;
}
</script>

<template>
  <div id="fronthud">
    <div class="tray">
      <span class="lbl">Doctrine</span>
      <span v-if="!tray.mine.length" class="none">none yet</span>
      <span
        v-for="c in tray.mine"
        :key="c.key"
        class="card mine"
        :title="c.known ? 'The enemy has found this out' : 'The enemy does not know this yet'"
        >{{ c.name }}<i v-if="c.known"> (known)</i></span
      >
      <span class="lbl">Enemy</span>
      <span v-if="!tray.theirs.length" class="none">none yet</span>
      <span v-for="(n, i) in tray.theirs" :key="i" class="card theirs" :class="{ hidden: n === '?' }">{{ n }}</span>
      <span class="next">{{ tray.next }}</span>
      <span v-if="tray.cut.length" class="cut">Cut off: {{ tray.cut.join(', ') }}</span>
    </div>
    <div v-if="offer.cards.length && folded" class="chip" @click="folded = false">
      Draft {{ offer.n }}: pick a card ({{ Math.ceil(offer.left) }}s)
    </div>
    <div v-else-if="offer.cards.length" class="draft">
      <div class="head">
        <b>Doctrine draft {{ offer.n }} of {{ DRAFT.at.length }}</b>
        <span>Pick one. The battle goes on; in {{ Math.ceil(offer.left) }}s the staff picks the best for you.</span>
        <button type="button" class="fold" @click="folded = true">Hide</button>
      </div>
      <div class="cards">
        <button
          v-for="c in offer.cards"
          :key="c.key"
          type="button"
          class="dcard"
          :class="{ good: c.good, bad: c.bad }"
          @click="pick(c.key)"
        >
          <div class="n">{{ c.name }}</div>
          <div class="b">{{ c.blurb }}</div>
          <div class="vs"><span class="s">Strong vs</span> {{ c.beats.join(', ') }}</div>
          <div class="vs"><span class="w">Weak vs</span> {{ c.weak.join(', ') }}</div>
          <div v-if="c.good" class="hint good">Counters a card the enemy has</div>
          <div v-if="c.bad" class="hint bad">The enemy has a card that counters it</div>
        </button>
      </div>
      <div class="timer"><div :style="{ width: (offer.left / DRAFT.window) * 100 + '%' }" /></div>
    </div>
  </div>
</template>
