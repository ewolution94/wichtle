<!-- The party's details: when, where, the budget, the kind of gifts, whether they carry a name, and the host's note. -->
<script lang="ts">
  import type { Details } from '../lib/api.ts';
  import { longDay, price } from '../lib/format.ts';
  import { t } from '../lib/i18n.svelte.ts';
  let { group }: { group: Details } = $props();
</script>

<dl class="dl">
  <dt>{t('event.when')}</dt>
  <dd>{longDay(group.party)}{#if group.time}, {group.time}{/if}</dd>
  {#if group.place}<dt>{t('event.where')}</dt><dd>{group.place}</dd>{/if}
  {#if group.budget !== null}<dt>{t('event.budget')}</dt><dd>{t('event.about', { price: price(group.budget) })}</dd>{/if}
  <dt>{t('event.gifts')}</dt>
  <dd>{group.gifts === 'motto' ? t('event.motto', { motto: group.motto }) : t(`event.${group.gifts}`)}</dd>
  {#if group.sender}<dt>{t('event.sender')}</dt><dd>{t(`event.${group.sender}`)}</dd>{/if}
  {#if group.note}<dt>{t('event.note')}</dt><dd>{group.note}</dd>{/if}
</dl>
