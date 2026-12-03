import { createApp } from 'vue';
import { createPinia } from 'pinia';
import App from './App.vue';
import router from './router';
// the fonts ship with the game (SIL Open Font License), so it looks the same offline and in the desktop app
import '@fontsource/barlow/400.css';
import '@fontsource/barlow/400-italic.css';
import '@fontsource/barlow/500.css';
import '@fontsource/barlow/700.css';
import '@fontsource/barlow-condensed/500.css';
import '@fontsource/barlow-condensed/600.css';
import './style.css';
// the player's settings (side colours, graphics) apply before anything is drawn
import './game/settings';

createApp(App).use(createPinia()).use(router).mount('#app');
