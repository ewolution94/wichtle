<!--
  Wishes: a few lines, each with a link the person pasted themselves (shown as a plain link, never
  fetched or rewritten). Editing: Enter or Add adds a line (a link anywhere in it becomes the line's
  link), × takes one away. `kind="not"` is the same list for what someone would rather not get: plain
  words, no links, five at most.
-->
<script lang="ts">
  import type { Wish } from '../lib/api.ts';
  import { t } from '../lib/i18n.svelte.ts';

  let { wishes, edit = false, onchange, kind = 'wish' }: { wishes: Wish[]; edit?: boolean; onchange?: (next: Wish[]) => Promise<boolean> | void; kind?: 'wish' | 'not' } = $props();

  let draft = $state('');
  const MAX = $derived(kind === 'wish' ? 8 : 5);

  /** "Socks https://shop.example/socks" → the words and the link. */
  function parse(text: string): Wish | null {
    if (kind === 'not') {
      const words = text.replace(/\s+/g, ' ').trim().slice(0, 120);
      return words ? { t: words, l: '' } : null;
    }
    const url = /https?:\/\/\S+/i.exec(text)?.[0] ?? '';
    const words = text.replace(url, '').replace(/\s+/g, ' ').trim().slice(0, 120);
    return words || url ? { t: words, l: url } : null;
  }

  function add(e?: Event) {
    e?.preventDefault();
    const wish = parse(draft);
    if (!wish || wishes.length >= MAX) return;
    const typed = draft;
    draft = '';
    // Refused (a link that isn't one): the words are back in the field.
    void Promise.resolve(onchange?.([...wishes, wish])).then((ok) => {
      if (ok === false && !draft) draft = typed;
    });
  }

  /** What's typed and not added yet counts too when the list is closed. */
  export const flush = () => add();

  const host = (url: string) => {
    try {
      return new URL(url).host.replace(/^www\./, '');
    } catch {
      return url;
    }
  };
</script>

{#if wishes.length}
  <ul class="wl" class:ro={!edit}>
    {#each wishes as w, i (i)}
      <li>
        <span class="wt">
          {#if w.t}<span>{w.t}</span>{/if}
          {#if w.l}<a class="lk" href={w.l} target="_blank" rel="noopener noreferrer nofollow">{host(w.l)}</a>{/if}
        </span>
        {#if edit}
          <button type="button" class="plain x" aria-label={t('wish.remove', { wish: w.t || host(w.l) })} onclick={() => onchange?.(wishes.filter((_, j) => j !== i))}>×</button>
        {/if}
      </li>
    {/each}
  </ul>
{/if}
{#if edit}
  {#if wishes.length < MAX}
    <form class="add" onsubmit={add}>
      <ewo-field
        label={kind === 'wish' ? t('wish.add') : t('not.add')}
        value={draft}
        maxlength={kind === 'wish' ? 400 : 120}
        placeholder={kind === 'wish' ? t('wish.addPh') : t('not.addPh')}
        hint={kind === 'wish' ? t('wish.addHint') : t('not.addHint')}
        oninput={(e) => (draft = e.currentTarget.value)}
      ></ewo-field>
      <ewo-button type="submit" disabled={!draft.trim()}>{t('wish.addButton')}</ewo-button>
    </form>
  {:else}
    <p class="hint">{kind === 'wish' ? t('wish.full') : t('not.full')}</p>
  {/if}
{/if}

<style>
  .add {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto;
    gap: 8px;
    align-items: start;
  }

  .add ewo-button {
    margin-top: 25px;
  }

  .wl {
    margin: 0;
    padding: 0;
    list-style: none;
    display: grid;
    border-radius: var(--m-r);
    background: var(--m-card);
    border: 1px solid var(--m-line);
  }

  li {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 10px 12px 10px 16px;
    font-size: 15.5px;
  }

  li + li {
    border-top: 1px solid var(--m-line);
  }

  .wt {
    display: grid;
    gap: 1px;
    min-width: 0;
    overflow-wrap: anywhere;
  }

  .lk {
    font-size: 13px;
    color: var(--m-ink-3);
    text-decoration: underline;
    text-underline-offset: 2px;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .x {
    margin-left: auto;
    width: 32px;
    height: 32px;
    flex: none;
    border-radius: 50%;
    display: grid;
    place-items: center;
    color: var(--m-ink-3);
    font-size: 20px;
    line-height: 1;
  }

  .x:hover {
    background: var(--m-sunk);
    color: var(--m-ink);
  }
</style>
