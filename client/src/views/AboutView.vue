<script setup lang="ts">
// About the war: a short, sourced page on what the game is about, what it leaves out, and what the war has cost the
// people who live through it. Open to everyone, signed in or not.
import { FIELD_NOTES, ABOUT_SOURCES } from '../game/data';
</script>

<template>
  <div class="page">
    <div class="card about" style="max-width: 860px; margin: 0 auto">
      <h1>About the <span>war</span></h1>
      <p>
        Russia began its full-scale invasion of Ukraine on 24 February 2022, eight years after it annexed Crimea and
        backed the war in the Donbas. The front now runs for more than a thousand kilometres, and since 2023 it has
        become the first war decided largely by small drones: cheap quadcopters that find a tank, a truck or a squad,
        and others that strike it, answered by jammers, nets and interceptors.
      </p>
      <p>
        Grey Zone is a strategy game about that front, on the Kharkiv and Sumy borders. Both sides are playable, and the
        sides are not mirror images: each has the strengths, the weaknesses and the costs the reporting describes. The
        numbers are simplified for play, but every mechanic stands for something really used there.
      </p>

      <h2>Civilians</h2>
      <p>
        The war's heaviest cost falls on people who never chose to fight. The UN's human rights monitoring mission had
        verified more than 13,000 civilians killed in Ukraine by mid-2025, among them hundreds of children, and says the
        real number is higher. Millions of Ukrainians have fled abroad or been driven from their homes inside the
        country. Civilians in the Russian border regions of Belgorod and Kursk have been killed too.
      </p>
      <p>
        The game does not show civilians being killed. It shows what it costs: civilian sites on both sides of the
        border can be hit, hitting them costs Ukraine public support, and the end screen of every battle counts the
        civilian sites and vehicles each side destroyed. Playing Russia, you see the Geran waves aimed at the power grid
        and the cities, the losses, and the soldiers who defect. Neither side is cheered on; the game asks you to
        understand why the decisions are hard.
      </p>

      <h2>Field notes</h2>
      <p class="dim">
        These also appear in the game the first time you meet what they describe, and in the manual (M).
      </p>
      <dl>
        <template v-for="n in FIELD_NOTES" :key="n.id">
          <dt>{{ n.title }}</dt>
          <dd>{{ n.text }}</dd>
        </template>
      </dl>

      <h2>Sources</h2>
      <ul>
        <li v-for="s in ABOUT_SOURCES" :key="s.url">
          <a :href="s.url" target="_blank" rel="noopener noreferrer">{{ s.name }}</a>
          <span class="dim">{{ s.what }}</span>
        </li>
      </ul>
      <p class="dim">
        Figures change as the war goes on: each note gives the date of its numbers. If you find one that is wrong or out
        of date, tell us on the game's GitHub page.
      </p>

      <h2>Helping</h2>
      <p>
        Humanitarian organisations working with people affected by the war include the
        <a href="https://www.icrc.org/" target="_blank" rel="noopener noreferrer"
          >International Committee of the Red Cross</a
        >, the
        <a href="https://www.unhcr.org/" target="_blank" rel="noopener noreferrer">UN Refugee Agency (UNHCR)</a> and
        <a href="https://www.msf.org/" target="_blank" rel="noopener noreferrer">Médecins Sans Frontières</a>.
      </p>
      <p style="margin-top: 18px">
        <router-link to="/"><button type="button" class="primary">Back to the game</button></router-link>
      </p>
    </div>
  </div>
</template>

<style scoped>
.about h2 {
  margin-top: 22px;
}
dl {
  margin: 0;
}
dt {
  font-weight: 700;
  margin-top: 10px;
}
dd {
  margin: 2px 0 0;
  line-height: 1.45;
  max-width: 70ch;
}
li {
  margin: 4px 0;
}
</style>
