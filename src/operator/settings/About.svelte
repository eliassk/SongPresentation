<script lang="ts">
  import { setUiLang, t, ui, UI_LANGS } from '../../shared/i18n.svelte';
  import { app } from '../store.svelte';
  import Seg from '../ui/Seg.svelte';
</script>

<h1>{t('App and updates')}</h1>
<section class="card block"><h2>{t('Language of the app')}</h2><p class="note">{t('Only the buttons and menus. Song texts do not change.')}</p><div><Seg raw label={t('Language of the app')} options={UI_LANGS.map((l) => [l.code, l.name] as const)} value={ui.lang} onchange={setUiLang} /></div></section>
<section class="card block"><h2>{t('Updates')}</h2><p class="note">{t('The app looks for updates by itself and asks before it downloads or restarts anything.')}</p><div class="listline"><span class="grow">{t('Your version')}</span><strong class="num">{app.state!.server.version}</strong></div></section>
