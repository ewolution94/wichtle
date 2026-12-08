<!--
  What kind of Wichteln this is, when it isn't the classic one: the motto, or Schrottwichteln (no
  wishes, no budget). A tag at the top of the group link and of each person's page, so nobody has to
  guess from the budget and the wishes. Nothing for the classic kind.
-->
<script lang="ts">
  import type { Details } from '../lib/api.ts';
  import { t } from '../lib/i18n.svelte.ts';

  let { group }: { group: Details } = $props();
</script>

{#if group.gifts === 'motto' && group.motto}
  <aside class="rules" aria-label={t('rules.mottoEye')}>
    <span class="eye">{t('rules.mottoEye')}</span>
    <p class="disp tt">{group.motto}</p>
  </aside>
{:else if group.gifts === 'junk'}
  <aside class="rules" aria-label={t('rules.junkEye')}>
    <span class="eye">{t('rules.junkEye')}</span>
    <p class="disp tt">{t('rules.junkTitle')}</p>
    <p class="body">{t('rules.junkBody')}</p>
  </aside>
{/if}

<style>
  /* A gift tag: a dashed cut line around it, the label in the accent. */
  .rules {
    display: grid;
    gap: 2px;
    padding: 12px 18px 14px;
    border-radius: var(--m-r);
    border: 1.5px dashed color-mix(in oklab, var(--m-accent) 55%, var(--m-line));
    background: color-mix(in oklab, var(--m-accent) 6%, var(--m-card));
    min-width: 0;
  }

  .eye {
    font-size: 12px;
    font-weight: 700;
    letter-spacing: 0.1em;
    text-transform: uppercase;
    color: var(--m-accent);
  }

  .tt {
    margin: 0;
    font-size: clamp(22px, 2.4vw, 26px);
    line-height: 1.1;
    overflow-wrap: anywhere;
  }

  .body {
    margin: 4px 0 0;
    color: var(--m-ink-2);
    max-width: 62ch;
  }
</style>
