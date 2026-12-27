<script lang="ts">
  import { t } from '../../shared/i18n.svelte';
  import { remoteUrls } from '../store.svelte';
  import Address from '../ui/Address.svelte';
</script>

<h1>{t('Phone remote')}</h1>
<section class="card block"><h2>{t('Open this address on the phone')}</h2><p class="note">{t('The phone must be on the same network as this computer.')}</p><div><Address urls={remoteUrls()} /></div></section>
<section class="card block">
  <h2>{t('What the phone can do')}</h2>
  <div>
    <div class="listline">{t('Next and previous verse')}</div>
    <div class="listline">{t('Show a song from the event, or by number')}</div>
    <div class="listline">{t('Blank the screens')}</div>
    <div class="listline"><span>{t('Switch LED looks off')}<br /><span class="fine">{t('All songs then use the standard look')}</span></span></div>
  </div>
</section>
