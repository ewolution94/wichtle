<!--
  The host's page (the host link, kept on this device). It opens with where the group stands (six
  steps, from the invite to the party) and the one thing to do now, with its button: send the link,
  remind whoever is missing, draw, remind whoever hasn't opened their door or got their gift ready.
  Under it the village (pick houses to tie households) and everyone in a table (rename, reset,
  remove, add); beside it the invite, the party and the host tools as a list: the unseal (every
  pair, address and wish for 30 minutes, with the code), the log, the host link and its code,
  drawing again and deleting the group. Never who drew whom, unless unsealed. Names can still come
  and go after the draw: either the draw is fitted (only the people next to them change) or
  everyone draws again.
-->
<script lang="ts">
  import { onMount, onDestroy, tick, untrack } from 'svelte';
  import Header from './Header.svelte';
  import Village, { type Unit } from './Village.svelte';
  import Event from './Event.svelte';
  import Gone from './Gone.svelte';
  import Practice from './Practice.svelte';
  import LiveStage from './LiveStage.svelte';
  import WishList from './WishList.svelte';
  import RoleTabs from './RoleTabs.svelte';
  import Steps from './Steps.svelte';
  import Now from './Now.svelte';
  import { ApiError, post, type Gifts, type HostPerson, type HostView, type LogLine, type Sender } from '../lib/api.ts';
  import { Loader } from '../lib/loader.svelte.ts';
  import { byGroup, byKey, forget, remember } from '../lib/known.svelte.ts';
  import { newKey, obtain, recovered } from '../lib/links.ts';
  import { go, linkTo } from '../lib/router.svelte.ts';
  import { act, copy, say, tellUnkept } from '../lib/ui.svelte.ts';
  import { t } from '../lib/i18n.svelte.ts';
  import { clock, day, dayOf, list, parseBudget, price, stamp, today } from '../lib/format.ts';

  let { key }: { key: string } = $props();

  // The unseal: a token from the code, sent with every load while it lasts (30 minutes, in memory).
  let token = $state('');
  let tokenUntil = $state(0);
  let sealTimer: ReturnType<typeof setTimeout> | undefined;

  const data = new Loader<HostView>(`/h/${key}`, key, (): Record<string, string> => (token ? { 'x-unseal': token } : {}));
  onMount(() => data.start());
  onDestroy(() => clearTimeout(sealTimer));

  const view = $derived(data.view);
  const g = $derived(view?.group);
  const drawn = $derived(!!view?.draw);
  const mine = $derived(view ? byGroup(view.groupKey) : undefined);
  const inside = $derived(view?.unsealed ?? null);

  $effect(() => {
    if (!view) return;
    remember({ group: view.groupKey, host: key, name: view.group.name, party: view.group.party, practice: view.group.practice });
    document.title = `${view.group.name} · Wichtle`;
  });
  const here = $derived(!!view);
  $effect(() => (here ? tellUnkept(`/h/${key}`) : undefined));
  $effect(() => {
    const entry = data.gone ? byKey(key) : null;
    if (entry?.host !== key) return;
    // A new host link was on its way: if it went through, this device has it.
    void recovered(entry.group).then((got) => {
      if (got?.kind !== 'h') return forget(entry.group, 'host');
      remember({ group: entry.group, host: got.key });
      go(`/h/${got.key}`, { replace: true });
    });
  });

  // ---- the village and households ----

  const units = $derived.by<Unit[]>(() => {
    if (!view) return [];
    const byId = new Map(view.people.map((p) => [p.id, p]));
    const done = new Set<string>();
    const out: Unit[] = [];
    const lit = (p: HostPerson) => (drawn ? p.opened : p.joined);
    for (const p of view.people) {
      if (done.has(p.id)) continue;
      const house = view.households.find((h) => h.includes(p.id));
      const members = (house ?? [p.id]).map((id) => byId.get(id)).filter((x): x is HostPerson => !!x);
      members.forEach((m) => done.add(m.id));
      out.push({ key: members.map((m) => m.id).join('+'), ids: members.map((m) => m.id), names: members.map((m) => m.name), lit: members.map(lit) });
    }
    return out;
  });

  let picked = $state<Set<string>>(new Set());
  const pickedUnits = $derived(units.filter((u) => u.ids.some((id) => picked.has(id))));
  const canTie = $derived(pickedUnits.length >= 2);
  const canUntie = $derived(pickedUnits.some((u) => u.ids.length > 1));

  function pick(u: Unit) {
    const next = new Set(picked);
    const on = u.ids.some((id) => next.has(id));
    for (const id of u.ids) on ? next.delete(id) : next.add(id);
    picked = next;
  }

  async function households(next: string[][], control: Element | null | undefined, redraw = false) {
    try {
      await post(`/h/${key}/households`, { households: next, redraw });
      picked = new Set();
      say(t('house.saved'), 'ok');
      void data.load();
    } catch (error) {
      if (error instanceof ApiError && error.body.error === 'redraw') {
        ask = {
          title: t('house.redrawTitle'),
          body: t('house.redrawBody'),
          options: [{ label: t('house.redrawYes'), variant: 'primary', run: (c) => households(next, c, true) }],
        };
        return;
      }
      await act(control, () => Promise.reject(error));
    }
  }

  let tieButton: HTMLElement | undefined = $state();
  let untieButton: HTMLElement | undefined = $state();
  const tie = () => {
    if (!view) return;
    const ids = pickedUnits.flatMap((u) => u.ids);
    void households([...view.households.filter((h) => !h.some((id) => ids.includes(id))), ids], tieButton);
  };
  const untie = () => {
    if (!view) return;
    const ids = new Set(pickedUnits.flatMap((u) => u.ids));
    void households(
      view.households.filter((h) => !h.some((id) => ids.has(id))),
      untieButton,
    );
  };

  // ---- asking first ----

  type Option = { label: string; variant?: 'primary' | 'danger'; run: (control: Element | null) => Promise<unknown> | void };
  let ask = $state<{ title: string; body: string; options: Option[] } | null>(null);
  let asking = $state(false);

  async function answer(o: Option, e: MouseEvent) {
    const control = e.currentTarget as Element;
    asking = true;
    try {
      await o.run(control);
    } finally {
      asking = false;
      ask = null;
    }
  }

  // ---- people ----

  let person = $state<HostPerson | null>(null);
  let renameTo = $state('');
  let renameButton: HTMLElement | undefined = $state();
  const personInside = $derived(person && inside ? inside.people.find((p) => p.id === person!.id) : undefined);
  const givesTo = (id: string) => inside?.pairs.find((p) => p.giver === id)?.to ?? '';

  function openPerson(p: HostPerson) {
    person = p;
    renameTo = p.name;
  }

  /** A tap on the row, but not on what's a control itself, and not the end of selecting a name. */
  function tapRow(e: MouseEvent, p: HostPerson) {
    if ((e.target as Element).closest('a, button, ewo-button') || !getSelection()?.isCollapsed) return;
    openPerson(p);
  }

  async function rename(e: SubmitEvent) {
    e.preventDefault();
    if (!person || !renameTo.trim() || renameTo.trim() === person.name) return;
    const done = await act(renameButton, () => post(`/h/${key}/rename`, { id: person!.id, name: renameTo.trim() }));
    if (!done) return;
    say(t('person.renamed'), 'ok');
    person = null;
    void data.load();
  }

  function resetClaim(p: HostPerson) {
    person = null;
    ask = {
      title: t('person.resetTitle', { name: p.name }),
      body: t('person.resetBody', { name: p.name }),
      options: [
        {
          label: t('person.resetYes'),
          variant: 'primary',
          run: async (c) => {
            if (await act(c, () => post(`/h/${key}/reset`, { id: p.id }))) {
              say(t('person.resetDone', { name: p.name }), 'ok');
              person = null;
              void data.load();
            }
          },
        },
      ],
    };
  }

  function remove(p: HostPerson) {
    const run = (mode?: 'patch' | 'redraw') => async (c: Element | null) => {
      const res = await act(c, () => post<{ changes: number; redrawn: boolean }>(`/h/${key}/remove`, { id: p.id, mode }));
      if (!res) return;
      person = null;
      say(res.redrawn ? t('person.removedRedrawn', { name: p.name }) : drawn ? t('person.removedPatched', { name: p.name, n: res.changes }) : t('person.removed', { name: p.name }), 'ok');
      void data.load();
    };
    person = null;
    ask = drawn
      ? {
          title: t('person.removeTitle', { name: p.name }),
          body: t('person.removeDrawn', { name: p.name }),
          options: [
            { label: t('person.removePatch'), variant: 'primary', run: run('patch') },
            { label: t('person.removeRedraw'), run: run('redraw') },
          ],
        }
      : {
          title: t('person.removeTitle', { name: p.name }),
          body: p.joined ? t('person.removeJoined', { name: p.name }) : t('person.removeBody', { name: p.name }),
          options: [{ label: t('person.removeYes'), variant: 'danger', run: run() }],
        };
  }

  // ---- adding names ----

  let names = $state('');
  let addButton: HTMLElement | undefined = $state();
  let addRedrawButton: HTMLElement | undefined = $state();
  const toAdd = $derived(
    names
      .split(/[\n,;]+/)
      .map((n) => n.replace(/\s+/g, ' ').trim())
      .filter(Boolean),
  );

  async function add(mode: 'patch' | 'redraw' | undefined, control: HTMLElement | undefined) {
    if (!toAdd.length) return;
    const res = await act(control, () => post<{ changes: number; redrawn: boolean }>(`/h/${key}/add`, { names: toAdd, mode }));
    if (!res) return;
    say(res.redrawn ? t('add.redrawn', { n: toAdd.length }) : drawn ? t('add.patched', { n: res.changes }) : t('add.done', { n: toAdd.length }), 'ok');
    names = '';
    void data.load();
  }

  // ---- the draw ----

  let drawButton: HTMLElement | undefined = $state();
  let sure = $state(false);
  let stageClosed = $state(0);
  // A live draw's stage, kept once seen: the server stops reporting it once its clock runs out (and
  // every door that opens fetches the view again), but the host's screen stays on "Drawn!" until closed.
  let stage = $state<{ until: number; n: number } | null>(null);
  $effect(() => {
    const s = view?.stage;
    if (s && s.until !== stageClosed && s.until !== untrack(() => stage?.until)) stage = s;
  });
  const joined = $derived(view ? view.people.filter((p) => p.joined).length : 0);
  const opened = $derived(view ? view.people.filter((p) => p.opened).length : 0);
  const ready = $derived(view ? view.people.filter((p) => p.ready).length : 0);
  const anyPost = $derived(!!view?.people.some((p) => p.handover === 'post'));

  async function setting(body: Record<string, unknown>) {
    try {
      await post(`/h/${key}/settings`, body);
    } catch (error) {
      await act(null, () => Promise.reject(error));
    }
    void data.load();
  }

  async function makeDraw() {
    const res = await act(drawButton, () => post<{ stage: { until: number; n: number } | null }>(`/h/${key}/draw`), t('draw.drawing'));
    sure = false;
    if (!res) return;
    if (res.stage) stage = res.stage;
    else say(t('draw.done'), 'ok');
    void data.load();
  }

  function redraw() {
    ask = {
      title: t('drawn.redrawTitle'),
      body: t('drawn.redrawBody'),
      options: [
        {
          label: t('drawn.redrawYes'),
          variant: 'danger',
          run: async (c) => {
            if (await act(c, () => post(`/h/${key}/redraw`))) {
              say(t('drawn.redrawn'), 'ok');
              void data.load();
            }
          },
        },
      ],
    };
  }

  const checkText = $derived.by(() => {
    const c = view?.check;
    if (!c || c.ok) return '';
    if (c.reason === 'few') return t('draw.few');
    const house = view!.households[c.household ?? -1] ?? [];
    const who = house.map((id) => view!.people.find((p) => p.id === id)?.name ?? '').filter(Boolean);
    return t('draw.household', { names: list(who) });
  });

  // ---- invite and remind ----

  const reminder = $derived.by(() => {
    if (!view) return '';
    const link = linkTo('g', view.groupKey);
    const names = (ps: HostPerson[]) => list(ps.map((p) => p.name));
    if (!drawn) {
      const missing = view.people.filter((p) => !p.joined);
      return missing.length ? t('remind.join', { group: view.group.name, names: names(missing), link }) : '';
    }
    const closed = view.people.filter((p) => !p.opened);
    if (closed.length) return t('remind.open', { group: view.group.name, names: names(closed), link });
    const waiting = view.people.filter((p) => !p.ready);
    return waiting.length ? t('remind.ready', { group: view.group.name, names: names(waiting), date: day(view.group.party) }) : '';
  });

  // ---- the party's details ----

  let editing = $state(false);
  let edit = $state({ name: '', party: '', time: '', place: '', budget: '', note: '', handover: 'post' as 'party' | 'post', gifts: 'classic' as Gifts, motto: '', sender: 'secret' as Sender, selfAdd: true });
  let editButton: HTMLElement | undefined = $state();
  const editCents = $derived(parseBudget(edit.budget));
  /** The details as they were when the sheet opened, and whether it's asking before it drops a change. */
  let editWas = '';
  let leaving = $state(false);
  let stayButton: HTMLElement | undefined = $state();

  /** A tap outside, Escape, the cross or a drag: with something changed, the sheet stays and asks. */
  function leaveEdit(e: CustomEvent) {
    if (!leaving && JSON.stringify(edit) === editWas) return void (editing = false);
    e.preventDefault();
    leaving = !leaving;
    if (leaving) void tick().then(() => stayButton?.focus());
  }

  function openEdit() {
    if (!g) return;
    edit = {
      name: g.name,
      party: g.party,
      time: g.time,
      place: g.place,
      budget: g.budget === null ? '' : price(g.budget),
      note: g.note,
      handover: g.handover,
      gifts: g.gifts,
      motto: g.motto,
      // A group from before this could be said: Secretly is how Wichteln usually goes.
      sender: g.sender ?? 'secret',
      selfAdd: g.selfAdd,
    };
    editWas = JSON.stringify(edit);
    leaving = false;
    editing = true;
  }

  async function saveEdit(e: SubmitEvent) {
    e.preventDefault();
    const junk = edit.gifts === 'junk';
    if (!edit.name.trim() || !edit.party || (!junk && Number.isNaN(editCents)) || (edit.gifts === 'motto' && !edit.motto.trim())) return say(t('new.fix'));
    // Schrottwichteln shows no budget, but keeps the one set, for a way back.
    const { budget: _typed, ...rest } = edit;
    const body = junk ? rest : { ...rest, budget: editCents };
    if (await act(editButton, () => post(`/h/${key}/settings`, body))) {
      editing = false;
      say(t('edit.saved'), 'ok');
      void data.load();
    }
  }

  // ---- host tools ----

  let code = $state('');
  let unsealButton: HTMLElement | undefined = $state();
  let oldCode = $state('');
  let nextCode = $state('');
  let codeButton: HTMLElement | undefined = $state();
  let codeOpen = $state(false);

  async function unseal(e: SubmitEvent) {
    e.preventDefault();
    const res = await act(unsealButton, () => post<{ token: string; until: number }>(`/h/${key}/unseal`, { code }));
    if (!res) return;
    token = res.token;
    tokenUntil = res.until;
    code = '';
    tool = '';
    clearTimeout(sealTimer);
    sealTimer = setTimeout(() => seal(false), Math.max(0, res.until - (Date.now() + data.offset)));
    void data.load();
  }

  async function seal(tell = true) {
    const was = token;
    token = '';
    tokenUntil = 0;
    clearTimeout(sealTimer);
    if (was) post(`/h/${key}/seal`, { token: was }).catch(() => {});
    if (tell) say(t('tools.sealed'), 'ok');
    void data.load();
  }

  async function changeCode(e: SubmitEvent) {
    e.preventDefault();
    if (nextCode.trim().length < 6) return say(t('new.need.code'));
    if (await act(codeButton, () => post(`/h/${key}/code`, { old: oldCode, next: nextCode }))) {
      oldCode = nextCode = '';
      codeOpen = false;
      token = '';
      say(t('tools.codeChanged'), 'ok');
      void data.load();
    }
  }

  function rekey() {
    ask = {
      title: t('tools.rekeyTitle'),
      body: t('tools.rekeyBody'),
      options: [
        {
          label: t('tools.rekeyYes'),
          variant: 'primary',
          run: async (c) => {
            if (!view) return;
            const group = view.groupKey;
            const host = await act(c, () => obtain({ group, kind: 'h', key: newKey() }, (k) => post(`/h/${key}/rekey`, { key: k })));
            if (!host) return;
            remember({ group, host });
            tool = '';
            say(t('tools.rekeyed'), 'ok');
            go(`/h/${host}`, { replace: true });
          },
        },
      ],
    };
  }

  function remove_group() {
    ask = {
      title: t('tools.deleteTitle'),
      body: t('tools.deleteBody'),
      options: [
        {
          label: t('tools.deleteYes'),
          variant: 'danger',
          run: async (c) => {
            if (!view) return;
            const group = view.groupKey;
            const res = await act(c, () => post(`/h/${key}/delete`).then(() => true));
            if (!res) return;
            forget(group);
            tool = '';
            say(t('tools.deleted'), 'ok');
            go('/', { replace: true });
          },
        },
      ],
    };
  }

  const logLine = (l: LogLine) => {
    const words: Record<string, string> = {
      created: t('log.created', { n: l.n ?? '' }),
      claim: t('log.claim', { n: l.n ?? '' }),
      join: t('log.join', { n: l.n ?? '' }),
      added: t('log.added', { n: l.n ?? '' }),
      removed: t('log.removed', { n: l.n ?? '' }),
      renamed: t('log.renamed', { n: l.n ?? '', to: l.to ?? '' }),
      reset: t('log.reset', { n: l.n ?? '' }),
      households: t('log.households'),
      drawn: l.live ? t('log.drawnLive') : t('log.drawn'),
      redrawn: t('log.redrawn'),
      patched: t('log.patched', { n: l.c ?? 0 }),
      unseal: t('log.unseal'),
      locked: t('log.locked'),
      code: t('log.code'),
      rekey: t('log.rekey'),
      recover: t('log.recover'),
      rules: t('log.rules'),
    };
    return words[l.t] ?? l.t;
  };

  const handoverWord = (h: HostPerson['handover']) => (h === 'post' ? t('handover.postShort') : t('handover.partyShort'));

  // ---- where the group stands: the step line and the one thing to do now ----

  type Phase = 'invite' | 'names' | 'draw' | 'doors' | 'gifts' | 'party';
  const PHASES: Phase[] = ['invite', 'names', 'draw', 'doors', 'gifts', 'party'];
  const missing = $derived(view ? view.people.filter((p) => !p.joined) : []);
  const closed = $derived(view ? view.people.filter((p) => !p.opened) : []);
  const shopping = $derived(view ? view.people.filter((p) => !p.ready) : []);
  const phase = $derived.by<Phase>(() => {
    if (!view) return 'invite';
    if (!drawn) {
      if (!view.people.some((p) => p.joined && !p.host)) return 'invite';
      return missing.length ? 'names' : 'draw';
    }
    if (closed.length) return 'doors';
    return shopping.length ? 'gifts' : 'party';
  });
  const steps = $derived.by(() => {
    if (!view || !g) return [];
    const all = view.people.length;
    return [
      { label: t('hstep.invite') },
      { label: t('hstep.names'), sub: t('drawn.of', { n: joined, all }) },
      { label: t('hstep.draw'), sub: view.draw ? stamp(view.draw.at) : '' },
      { label: t('hstep.doors'), sub: drawn ? t('drawn.of', { n: opened, all }) : '' },
      { label: t('hstep.gifts'), sub: drawn ? t('drawn.of', { n: ready, all }) : '' },
      { label: t('hstep.party'), sub: day(g.party) },
    ];
  });
  /** Up to three names, or nothing: a title names people only while it stays short. */
  const few = (ps: HostPerson[]) => (ps.length && ps.length <= 3 ? list(ps.map((p) => p.name)) : '');
  const nowTitle = $derived.by(() => {
    if (!view || !g) return '';
    const all = view.people.length;
    switch (phase) {
      case 'invite':
        return t('hnow.invite');
      case 'names':
        return few(missing) ? t('hnow.names', { names: few(missing) }) : t('hnow.namesMany', { n: missing.length });
      case 'draw':
        return t('hnow.draw');
      case 'doors':
        return few(closed) ? t('hnow.doors', { names: few(closed) }) : t('hnow.doorsMany', { n: closed.length });
      case 'gifts':
        return t('hnow.gifts', { ready, all });
      default:
        return t('hnow.party');
    }
  });
  const nowBody = $derived.by(() => {
    if (!view || !g) return '';
    const all = view.people.length;
    switch (phase) {
      case 'invite':
        return t('hnow.inviteBody');
      case 'names':
        return t('hnow.namesBody', { joined, all });
      case 'draw':
        return t('hnow.drawBody', { all });
      case 'doors':
        return t('hnow.doorsBody', { opened, all });
      case 'gifts':
        return few(shopping) ? t('hnow.giftsBody', { names: few(shopping), date: day(g.party) }) : t('hnow.giftsBodyMany', { date: day(g.party) });
      default:
        return t('hnow.partyBody', { date: day(g.party) });
    }
  });
  // How the draw goes (shape and moment): one line in the card, the controls behind "Change".
  let how = $state(false);

  // ---- host tools: one sheet, opened at the tool picked from the list on the page ----

  type Tool = 'unseal' | 'log' | 'link';
  let tool = $state<Tool | ''>('');
  const toolTitle = (x: Tool | '') => (x === 'unseal' ? t('tools.unsealTitle') : x === 'log' ? t('tools.logTitle') : t('host.keepTitle'));
  const ICONS = {
    unseal: 'M2.5 12s3.5-6.5 9.5-6.5S21.5 12 21.5 12s-3.5 6.5-9.5 6.5S2.5 12 2.5 12zM12 9.2a2.8 2.8 0 1 0 0 5.6a2.8 2.8 0 1 0 0-5.6z',
    log: 'M6 5.5h12M6 10h12M6 14.5h8M6 19h5',
    link: 'M8.5 18a3.5 3.5 0 1 0 0-7a3.5 3.5 0 1 0 0 7zM11 12.5l8-8M16.5 7l2.5 2.5M14 9.5l2 2',
    redraw: 'M19.5 12a7.5 7.5 0 1 1-2.2-5.3M19.5 4.5v4.5H15',
    delete: 'M5 7h14M10 7V4.5h4V7M7 7l1 13h8l1-13',
  };
</script>

<Header title={view?.group.name}>
  <ewo-connection state={data.conn}></ewo-connection>
  {#if view}
    <span class="chip">{t('host.chip')}</span>
  {/if}
</Header>

{#if data.gone}
  <Gone kind="h" />
{:else if view && g}
  <main>
    {#if g.practice}<Practice until={g.deleteAt} host />{/if}
    {#if inside}
      <div class="banner warn unsealed" role="status">
        <span>{t('tools.unsealedLine', { time: clock(tokenUntil || inside.until) })}</span>
        <ewo-button size="sm" variant="primary" onclick={() => seal()}>{t('tools.seal')}</ewo-button>
      </div>
    {/if}

    {#if mine?.me}<RoleTabs host={key} me={mine.me} current="host" />{/if}

    <h1 class="vh">{g.name}</h1>
    <Steps label={t('hstep.label')} items={steps} now={PHASES.indexOf(phase)} />

    <div class="cols">
      <div class="left">
        <div class="o-now">
          <Now title={nowTitle}>
            <p class="body">{nowBody}</p>
            {#if !drawn}
              {#if checkText}<div class="banner warn">{checkText}</div>{/if}
              <div class="how">
                <span>{g.shape === 'chain' ? t('draw.chain') : t('draw.any')} · {g.moment === 'quiet' ? t('draw.quiet') : t('draw.live')}</span>
                <ewo-button size="sm" variant="quiet" aria-expanded={how} onclick={() => (how = !how)}>{how ? t('hnow.howDone') : t('hnow.how')}</ewo-button>
              </div>
              {#if how}
                <div class="how-set">
                  <div class="fld">
                    <span class="lbl">{t('draw.shape')}</span>
                    <ewo-segmented stretch label={t('draw.shape')} value={g.shape} onchange={(e) => setting({ shape: e.detail.value })}>
                      <option value="chain">{t('draw.chain')}</option>
                      <option value="any">{t('draw.any')}</option>
                    </ewo-segmented>
                    <p class="hint">{g.shape === 'chain' ? t('draw.chainHint') : t('draw.anyHint')}</p>
                  </div>
                  <div class="fld">
                    <span class="lbl">{t('draw.moment')}</span>
                    <ewo-segmented stretch label={t('draw.moment')} value={g.moment} onchange={(e) => setting({ moment: e.detail.value })}>
                      <option value="quiet">{t('draw.quiet')}</option>
                      <option value="live">{t('draw.live')}</option>
                    </ewo-segmented>
                    <p class="hint">{g.moment === 'quiet' ? t('draw.quietHint') : t('draw.liveHint')}</p>
                  </div>
                </div>
              {/if}
              {#if sure}
                <div class="sure">
                  <p><b>{t('draw.sure', { n: view.people.length })}</b></p>
                  <div class="acts">
                    <ewo-button bind:this={drawButton} variant="primary" onclick={makeDraw}>{g.moment === 'live' ? t('draw.goLive') : t('draw.go')}</ewo-button>
                    <ewo-button variant="quiet" onclick={() => (sure = false)}>{t('draw.notYet')}</ewo-button>
                  </div>
                </div>
              {:else}
                <div class="acts">
                  {#if phase === 'invite'}
                    <ewo-button variant="primary" size="lg" onclick={() => copy(linkTo('g', view.groupKey), t('copy.done'))}>{t('hnow.copyLink')}</ewo-button>
                  {:else if phase === 'names' && reminder}
                    <ewo-button variant="primary" size="lg" onclick={() => copy(reminder, t('remind.copied'))}>{t('remind.copy')}</ewo-button>
                  {/if}
                  <ewo-button variant={phase === 'draw' ? 'primary' : 'default'} size="lg" disabled={!view.check.ok} onclick={() => (sure = true)}>{t('draw.button')}</ewo-button>
                </div>
              {/if}
            {:else}
              {#if reminder && phase !== 'party'}
                <div class="acts"><ewo-button variant="primary" size="lg" onclick={() => copy(reminder, t('remind.copied'))}>{t('remind.copy')}</ewo-button></div>
              {/if}
              {#if view.draw}
                <p class="hint">
                  {t('hnow.drawnLine', { when: stamp(view.draw.at), shape: view.draw.shape === 'chain' ? t('draw.chain') : t('draw.any') })}{#if view.draw.round > 1} · {t('drawn.round', { n: view.draw.round })}{/if}.
                  {#if !inside}{t('drawn.sealed')}{/if}
                </p>
              {/if}
            {/if}
          </Now>
        </div>

        <section class="card vcard o-village" aria-label={t('village.title')}>
          <Village {units} label={t('village.label')} selectable selected={picked} onpick={pick} />
          <div class="house-bar">
            {#if picked.size}
              <ewo-button bind:this={tieButton} size="sm" variant="primary" disabled={!canTie} onclick={tie}>{t('house.tie')}</ewo-button>
              {#if canUntie}<ewo-button bind:this={untieButton} size="sm" onclick={untie}>{t('house.untie')}</ewo-button>{/if}
              <ewo-button size="sm" variant="quiet" onclick={() => (picked = new Set())}>{t('house.clear')}</ewo-button>
            {:else}
              <p class="hint">{t('house.hint')}</p>
            {/if}
          </div>
        </section>

        <section class="card o-people">
          <h3>{t('host.people', { n: view.people.length })}</h3>
          <ewo-table hover sticky label={t('host.people', { n: view.people.length })}>
            <table>
              <thead>
                <tr>
                  <th scope="col">{t('col.name')}</th>
                  {#if drawn}
                    <th scope="col">{t('col.opened')}</th>
                    <th scope="col">{t('col.ready')}</th>
                    {#if anyPost}<th scope="col">{t('col.parcel')}</th>{/if}
                    {#if inside}<th scope="col">{t('col.gives')}</th>{/if}
                  {:else}
                    <th scope="col">{t('col.joined')}</th>
                    <th scope="col">{t('col.handover')}</th>
                    {#if g.gifts !== 'junk'}<th scope="col">{t('col.wishes')}</th>{/if}
                  {/if}
                  {#if inside}<th scope="col">{t('col.address')}</th>{/if}
                  <th scope="col"><span class="vh">{t('col.actions')}</span></th>
                </tr>
              </thead>
              <tbody>
                {#each view.people as p (p.id)}
                  {@const pi = inside?.people.find((x) => x.id === p.id)}
                  <!-- On a phone Edit is out of sight, so a tap anywhere on the row opens the same; the keyboard has Edit. -->
                  <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions -->
                  <tr onclick={(e) => tapRow(e, p)}>
                    <th scope="row">
                      <span class="pn">
                        <span>{p.name}<svg class="pen" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 19l1-4L16.5 4.5a1.8 1.8 0 0 1 2.6 0l.4.4a1.8 1.8 0 0 1 0 2.6L9 18z" /></svg></span>
                        {#if p.host}<span class="tag">{t('host.tag')}</span>{/if}
                        {#if p.dummy}<span class="tag dummy">{t('practice.dummy')}</span>{/if}
                      </span>
                    </th>
                    {#if drawn}
                      <td><span class="mk" class:on={p.opened}></span><span class="vh">{p.opened ? t('yes') : t('no')}</span></td>
                      <td><span class="mk" class:on={p.ready}></span><span class="vh">{p.ready ? t('yes') : t('no')}</span></td>
                      {#if anyPost}<td class="small">{p.handover === 'post' ? (p.parcel === 'arrived' ? t('parcel.arrived') : p.parcel === 'way' ? t('parcel.way') : t('parcel.none')) : '–'}</td>{/if}
                      {#if inside}<td class="small"><b>{givesTo(p.id)}</b></td>{/if}
                    {:else}
                      <td><span class="mk" class:on={p.joined}></span><span class="vh">{p.joined ? t('yes') : t('no')}</span></td>
                      <td class="small">{p.joined ? handoverWord(p.handover) : '–'}</td>
                      {#if g.gifts !== 'junk'}<td class="small">{p.joined ? (p.wishes ? t('yes') : t('no')) : '–'}</td>{/if}
                    {/if}
                    {#if inside}<td class="small addr">{pi?.handover === 'post' ? pi.address || t('person.noAddress') : '–'}</td>{/if}
                    <td class="act">
                      {#if p.key}<a class="look" href={`/p/${p.key}`} target="_blank" rel="noopener">{t('practice.look')}</a>{/if}
                      <ewo-button size="sm" variant="quiet" onclick={() => openPerson(p)}>{t('person.edit')}</ewo-button>
                    </td>
                  </tr>
                {/each}
              </tbody>
            </table>
          </ewo-table>
          <form class="add" onsubmit={(e) => (e.preventDefault(), !drawn && add(undefined, addButton))}>
            <ewo-field
              label={t('add.label')}
              placeholder={t('add.ph')}
              value={names}
              hint={drawn ? t('add.hintDrawn') : t('add.hint')}
              oninput={(e) => (names = e.currentTarget.value)}
            ></ewo-field>
            <div class="add-acts">
              {#if drawn}
                <ewo-button bind:this={addButton} variant="primary" disabled={!toAdd.length} onclick={() => add('patch', addButton)}>{t('add.patch')}</ewo-button>
                <ewo-button bind:this={addRedrawButton} disabled={!toAdd.length} onclick={() => add('redraw', addRedrawButton)}>{t('add.redraw')}</ewo-button>
              {:else}
                <ewo-button bind:this={addButton} type="submit" variant="primary" disabled={!toAdd.length}>{toAdd.length > 1 ? t('add.many', { n: toAdd.length }) : t('add.one')}</ewo-button>
              {/if}
            </div>
          </form>
        </section>
      </div>

      <div class="right">
        <section class="card o-invite">
          <h3>{t('invite.title')}</h3>
          <p class="hint">{t('invite.body')}</p>
          <div class="linkrow"><code>{linkTo('g', view.groupKey)}</code><ewo-button size="sm" variant="primary" onclick={() => copy(linkTo('g', view.groupKey), t('copy.done'))}>{t('copy.link')}</ewo-button></div>
        </section>

        <section class="card o-party">
          <div class="sec-h"><h3>{t('event.title')}</h3><span class="sp"></span><ewo-button size="sm" variant="quiet" onclick={openEdit}>{t('edit.open')}</ewo-button></div>
          <Event group={g} />
          <p class="hint">{g.handover === 'post' ? t('edit.handoverPost') : t('edit.handoverParty')}</p>
          {#if !g.sender}<p class="hint warn-t">{t('gifts.unset')}</p>{/if}
        </section>

        <section class="card o-tools">
          <h3>{t('tools.title')}</h3>
          <div class="trows">
            {@render toolRow('unseal', t('tools.unsealTitle'), inside ? t('tools.unsealedLine', { time: clock(tokenUntil || inside.until) }) : t('tools.unsealRow'), () => (tool = 'unseal'))}
            {@render toolRow('log', t('tools.logTitle'), t('tools.logRow'), () => (tool = 'log'))}
            {@render toolRow('link', t('host.keepTitle'), t('tools.linkRow'), () => (tool = 'link'))}
            {#if drawn}{@render toolRow('redraw', t('drawn.redraw'), t('tools.redrawRow'), redraw)}{/if}
            {@render toolRow('delete', t('tools.deleteTitle'), t('tools.deleteRow', { date: dayOf(g.deleteAt) }), remove_group, true)}
          </div>
        </section>
      </div>
    </div>
  </main>

  {#if stage}
    <LiveStage n={stage.n} until={stage.until} offset={data.offset} onclose={() => ((stageClosed = stage?.until ?? 0), (stage = null))} />
  {/if}
{:else if data.failed}
  <main><ewo-empty heading={t('err.offline')} variant="dashed"><ewo-button slot="actions" onclick={() => data.load()}>{t('retry')}</ewo-button></ewo-empty></main>
{/if}

<!-- One person -->
<ewo-sheet open={!!person} label={person?.name ?? ''} oncancel={() => (person = null)} onclose={() => (person = null)}>
  <span slot="heading" class="disp sheet-h">{person?.name ?? ''}</span>
  {#if person}
    <div class="form">
      <p class="hint">
        {person.joined ? t('person.joined') : t('person.notJoined')}
        {#if drawn} · {person.opened ? t('person.opened') : t('person.notOpened')}{/if}
      </p>
      {#if personInside}
        <div class="inside">
          {#if drawn}<p><b>{t('person.gives', { name: givesTo(person.id) })}</b></p>{/if}
          <p class="lbl">{t('me.handover')}</p>
          <p>{personInside.handover === 'post' ? personInside.address || t('person.noAddress') : t('handover.party')}</p>
          <p class="lbl">{t('me.wishes')}</p>
          {#if personInside.wishes.length}<WishList wishes={personInside.wishes} />{:else}<p class="hint">{t('person.noWishes')}</p>{/if}
          {#if personInside.not.length}<p><b>{t('me.not')}:</b> {personInside.not.join(' · ')}</p>{/if}
        </div>
      {/if}
      <form class="row" onsubmit={rename}>
        <ewo-field label={t('person.rename')} value={renameTo} maxlength="40" oninput={(e) => (renameTo = e.currentTarget.value)}></ewo-field>
        <ewo-button bind:this={renameButton} type="submit" disabled={!renameTo.trim() || renameTo.trim() === person.name}>{t('person.save')}</ewo-button>
      </form>
      {#if person.key}
        <ewo-button variant="quiet" href={`/p/${person.key}`} target="_blank">{t('practice.lookAs', { name: person.name })}</ewo-button>
      {/if}
      {#if person.joined}
        <div class="danger-row">
          <ewo-button stretch onclick={() => person && resetClaim(person)}>{t('person.reset')}</ewo-button>
          <p class="hint">{t('person.resetHint')}</p>
        </div>
      {/if}
      <ewo-button variant="danger" stretch onclick={() => person && remove(person)}>{t('person.remove')}</ewo-button>
    </div>
  {/if}
</ewo-sheet>

<!-- The party's details -->
<ewo-sheet open={editing} label={t('edit.title')} oncancel={leaveEdit} onclose={() => (editing = leaving = false)}>
  <span slot="heading" class="disp sheet-h">{leaving ? t('edit.leaveTitle') : t('edit.title')}</span>
  {#if leaving}
    <div class="form">
      <p>{t('edit.leaveBody')}</p>
      <ewo-button bind:this={stayButton} variant="primary" stretch onclick={() => (leaving = false)}>{t('edit.stay')}</ewo-button>
      <ewo-button variant="danger" stretch onclick={() => (editing = false)}>{t('edit.leave')}</ewo-button>
    </div>
  {/if}
  <form class="form" class:away={leaving} onsubmit={saveEdit} novalidate>
    <ewo-field label={t('new.name')} value={edit.name} maxlength="60" required oninput={(e) => (edit.name = e.currentTarget.value)}></ewo-field>
    <div class="two">
      <ewo-field label={t('new.date')} type="date" min={edit.party && edit.party < today() ? edit.party : today()} value={edit.party} required onchange={(e) => (edit.party = e.currentTarget.value)} oninput={(e) => (edit.party = e.currentTarget.value)}></ewo-field>
      <ewo-field label={t('new.time')} type="time" value={edit.time} hint={t('optional')} onchange={(e) => (edit.time = e.currentTarget.value)} oninput={(e) => (edit.time = e.currentTarget.value)}></ewo-field>
    </div>
    <ewo-field label={t('new.place')} value={edit.place} maxlength="120" hint={t('optional')} oninput={(e) => (edit.place = e.currentTarget.value)}></ewo-field>
    {#if edit.gifts !== 'junk'}
      <ewo-field label={t('new.budget')} placeholder="25€" value={edit.budget} inputmode="decimal" hint={t('new.budgetHint')} error={Number.isNaN(editCents) ? t('new.need.budget') : ''} oninput={(e) => (edit.budget = e.currentTarget.value)}></ewo-field>
    {/if}
    <ewo-field label={t('new.note')} value={edit.note} multiline rows="3" autogrow maxlength="600" hint={t('optional')} oninput={(e) => (edit.note = e.currentTarget.value)}></ewo-field>
    <div class="fld">
      <span class="lbl">{t('gifts.kind')}</span>
      <ewo-segmented stretch label={t('gifts.kind')} value={edit.gifts} onchange={(e) => (edit.gifts = e.detail.value as Gifts)}>
        <option value="classic">{t('gifts.classic')}</option>
        <option value="motto">{t('gifts.motto')}</option>
        <option value="junk">{t('gifts.junk')}</option>
      </ewo-segmented>
      <p class="hint">{t(`gifts.${edit.gifts}Hint`)}</p>
    </div>
    {#if edit.gifts === 'motto'}
      <ewo-field label={t('gifts.mottoLabel')} placeholder={t('gifts.mottoPh')} value={edit.motto} maxlength="80" required error={edit.motto.trim() ? '' : t('gifts.needMotto')} oninput={(e) => (edit.motto = e.currentTarget.value)}></ewo-field>
    {/if}
    <div class="fld">
      <span class="lbl">{t('gifts.sender')}</span>
      <ewo-segmented stretch label={t('gifts.sender')} value={edit.sender} onchange={(e) => (edit.sender = e.detail.value as Sender)}>
        <option value="secret">{t('gifts.secret')}</option>
        <option value="named">{t('gifts.named')}</option>
      </ewo-segmented>
      <p class="hint">{t(`gifts.${edit.sender}Hint`)}</p>
    </div>
    <div class="fld">
      <span class="lbl">{t('new.handover')}</span>
      <ewo-segmented stretch label={t('new.handover')} value={edit.handover} onchange={(e) => (edit.handover = e.detail.value as 'party' | 'post')}>
        <option value="party">{t('handover.party')}</option>
        <option value="post">{t('handover.post')}</option>
      </ewo-segmented>
      <p class="hint">{t('new.handoverHint')}</p>
    </div>
    <ewo-switch row checked={edit.selfAdd} disabled={drawn} onchange={(e) => (edit.selfAdd = e.detail.checked)}>{t('new.selfAdd')}<span slot="hint">{drawn ? t('edit.selfAddDrawn') : t('new.selfAddHint')}</span></ewo-switch>
    <ewo-button bind:this={editButton} type="submit" variant="primary" stretch>{t('edit.save')}</ewo-button>
  </form>
</ewo-sheet>

<!-- Host tools: one sheet, opened at the tool picked from the list on the page -->
<ewo-sheet open={!!tool} label={toolTitle(tool)} oncancel={() => (tool = '')} onclose={() => (tool = '')}>
  <span slot="heading" class="disp sheet-h">{toolTitle(tool)}</span>
  <div class="form tools">
    {#if tool === 'unseal'}
      <section class="tool">
        {#if inside}
          <p>{t('tools.unsealedLine', { time: clock(tokenUntil || inside.until) })}</p>
          <ewo-button variant="primary" onclick={() => seal()}>{t('tools.seal')}</ewo-button>
        {:else}
          <p class="hint">{t('tools.unsealBody')}</p>
          <form class="row" onsubmit={unseal}>
            <ewo-field label={t('tools.code')} value={code} autocomplete="off" required oninput={(e) => (code = e.currentTarget.value)}></ewo-field>
            <ewo-button bind:this={unsealButton} type="submit" variant="primary" disabled={!code.trim()}>{t('tools.unseal')}</ewo-button>
          </form>
        {/if}
      </section>
    {:else if tool === 'log'}
      <section class="tool">
        <p class="hint">{t('tools.logBody')}</p>
        <ol class="log">
          {#each [...view?.log ?? []].reverse() as l, i (i)}
            <li><span class="when">{stamp(l.at)}</span><span>{logLine(l)}</span></li>
          {/each}
        </ol>
      </section>
    {:else if tool === 'link'}
      <section class="tool">
        <p class="hint">{t('host.keep')}</p>
        <div class="linkrow"><code>{linkTo('h', key)}</code><ewo-button size="sm" onclick={() => copy(linkTo('h', key), t('copy.done'))}>{t('copy.link')}</ewo-button></div>
      </section>

      <section class="tool">
        <h4>{t('tools.codeTitle')}</h4>
        {#if codeOpen}
          <form class="form" onsubmit={changeCode}>
            <ewo-field label={t('tools.oldCode')} value={oldCode} autocomplete="off" required oninput={(e) => (oldCode = e.currentTarget.value)}></ewo-field>
            <ewo-field label={t('tools.newCode')} value={nextCode} autocomplete="off" maxlength="64" required hint={t('new.codeHint')} oninput={(e) => (nextCode = e.currentTarget.value)}></ewo-field>
            <ewo-button bind:this={codeButton} type="submit" variant="primary">{t('tools.changeCode')}</ewo-button>
          </form>
        {:else}
          <p class="hint">{t('tools.codeBody')}</p>
          <ewo-button onclick={() => (codeOpen = true)}>{t('tools.changeCode')}</ewo-button>
        {/if}
      </section>

      <section class="tool">
        <h4>{t('tools.rekeyTitle')}</h4>
        <p class="hint">{t('tools.rekeyHint')}</p>
        <ewo-button onclick={rekey}>{t('tools.rekey')}</ewo-button>
      </section>
    {/if}
  </div>
</ewo-sheet>

{#snippet toolRow(id: keyof typeof ICONS, label: string, sub: string, run: () => void, danger = false)}
  <button type="button" class="plain trow" class:danger aria-label={label} aria-describedby={`tool-${id}`} onclick={run}>
    <svg viewBox="0 0 24 24" aria-hidden="true"><path d={ICONS[id]} /></svg>
    <b>{label}</b>
    <span id={`tool-${id}`}>{sub}</span>
    <svg class="chev" viewBox="0 0 24 24" aria-hidden="true"><path d="M9.5 6l6 6-6 6" /></svg>
  </button>
{/snippet}

<!-- Asking first -->
<ewo-sheet open={!!ask} label={ask?.title ?? ''} oncancel={() => !asking && (ask = null)} onclose={() => !asking && (ask = null)}>
  <span slot="heading" class="disp sheet-h">{ask?.title ?? ''}</span>
  {#if ask}
    <div class="form">
      <p>{ask.body}</p>
      {#each ask.options as o (o.label)}
        <ewo-button variant={o.variant ?? 'default'} stretch onclick={(e) => answer(o, e)}>{o.label}</ewo-button>
      {/each}
      <ewo-button variant="quiet" stretch onclick={() => (ask = null)}>{t('cancel')}</ewo-button>
    </div>
  {/if}
</ewo-sheet>

<style>
  main {
    max-width: 1280px;
    margin: 0 auto;
    padding: 24px max(28px, env(safe-area-inset-right)) 64px max(28px, env(safe-area-inset-left));
    display: grid;
    gap: 18px;
  }

  .chip {
    font-size: 13.5px;
    font-weight: 700;
    padding: 3px 12px;
    border-radius: 999px;
    background: var(--m-sunk);
    color: var(--m-ink-2);
    white-space: nowrap;
  }

  .unsealed {
    display: flex;
    align-items: center;
    gap: 12px;
    flex-wrap: wrap;
  }

  /* The Next step card's sentence, and how the draw goes behind "Change". */
  .body {
    font-size: 16px;
    color: var(--m-ink-2);
    max-width: 62ch;
  }

  .how {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 4px 10px;
    font-size: 14.5px;
    color: var(--m-ink-2);
  }

  .how-set {
    display: grid;
    grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
    gap: 14px 18px;
    align-items: start;
    padding: 14px 16px;
    border-radius: var(--m-r);
    background: var(--m-sunk);
  }

  h4 {
    font-size: 16px;
    font-weight: 700;
  }

  .cols {
    display: grid;
    grid-template-columns: minmax(0, 1fr) minmax(300px, 360px);
    gap: 24px;
    align-items: start;
  }

  .left,
  .right {
    display: grid;
    gap: 18px;
    min-width: 0;
  }

  .sec-h {
    display: flex;
    align-items: center;
    gap: 10px;
    min-width: 0;
  }

  .warn-t {
    color: var(--m-warn);
  }

  .vcard {
    padding-bottom: 14px;
  }

  .house-bar {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px;
    min-height: 34px;
  }

  .pn {
    display: inline-flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px;
    font-weight: 700;
  }

  .tag {
    font-size: 11.5px;
    font-weight: 700;
    letter-spacing: 0.03em;
    padding: 1px 8px;
    border-radius: 999px;
    background: color-mix(in oklab, var(--m-accent) 14%, transparent);
    color: var(--m-accent);
  }

  .tag.dummy {
    background: var(--m-sunk);
    color: var(--m-ink-3);
  }

  /* The words for screen readers stay in their own cell: out of the flow, they made the phone's page wider. */
  td,
  th[scope='col']:last-child {
    position: relative;
  }

  td.small {
    font-size: 13.5px;
    color: var(--m-ink-2);
  }

  td.addr {
    white-space: pre-line;
    min-width: 160px;
  }

  tbody tr {
    cursor: pointer;
  }

  .pen {
    display: none;
    width: 15px;
    height: 15px;
    fill: none;
    stroke: var(--m-ink-3);
    stroke-width: 1.8;
    stroke-linejoin: round;
  }

  .form.away {
    display: none;
  }

  td.act {
    text-align: end;
    white-space: nowrap;
  }

  .look {
    font-size: 13px;
    font-weight: 700;
    color: var(--m-accent);
    margin-right: 6px;
  }

  .add {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto;
    gap: 10px;
    align-items: start;
    padding-top: 4px;
  }

  .add-acts {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    padding-top: 24px;
  }

  .fld {
    display: grid;
    gap: 6px;
  }

  /* Host tools as rows on the page: what each does, one tap to it. */
  .trows {
    display: grid;
  }

  .trow {
    display: grid;
    grid-template-columns: 22px minmax(0, 1fr) 16px;
    column-gap: 12px;
    align-items: center;
    padding: 10px 4px;
    border-top: 1px solid var(--m-line);
  }

  .trow:first-child {
    border-top: 0;
    padding-top: 4px;
  }

  .trow svg {
    grid-row: 1 / span 2;
    width: 20px;
    height: 20px;
    fill: none;
    stroke: var(--m-ink-2);
    stroke-width: 1.7;
    stroke-linecap: round;
    stroke-linejoin: round;
  }

  .trow .chev {
    grid-column: 3;
    width: 16px;
    height: 16px;
    stroke: var(--m-ink-3);
  }

  .trow b {
    font-size: 15px;
    font-weight: 700;
  }

  .trow span {
    grid-column: 2;
    font-size: 13px;
    line-height: 1.35;
    color: var(--m-ink-3);
  }

  .trow.danger b,
  .trow.danger svg:not(.chev) {
    color: var(--m-accent);
    stroke: var(--m-accent);
  }

  @media (hover: hover) {
    .trow:hover b {
      text-decoration: underline;
      text-underline-offset: 3px;
    }
  }

  .trow:focus-visible {
    outline: var(--ewo-focus);
    outline-offset: 2px;
  }

  .sure {
    display: grid;
    gap: 10px;
    padding: 12px 14px;
    border-radius: var(--m-r);
    background: var(--m-sunk);
  }

  .acts {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
  }

  .sheet-h {
    font-size: 28px;
  }

  .form {
    display: grid;
    gap: 12px;
  }

  .row {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto;
    gap: 10px;
    align-items: end;
  }

  .two {
    display: grid;
    grid-template-columns: minmax(0, 1.4fr) minmax(0, 1fr);
    gap: 12px;
    /* A field is a grid of its own: stretched to its neighbour's height it would spread its label and box apart. */
    align-items: start;
  }

  .inside {
    display: grid;
    gap: 6px;
    padding: 12px 14px;
    border-radius: var(--m-r);
    background: color-mix(in oklab, var(--m-warn) 8%, var(--m-card));
    border: 1px solid color-mix(in oklab, var(--m-warn) 30%, transparent);
    white-space: pre-line;
  }

  .danger-row {
    display: grid;
    gap: 6px;
  }

  .tools {
    gap: 22px;
  }

  .tool {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 8px;
    justify-items: start;
  }

  /* Buttons keep their own width; a form or the link row takes the sheet's, so a long link ends in "…". */
  .tool > form,
  .tool > .row,
  .tool > .linkrow {
    justify-self: stretch;
  }

  .log {
    list-style: none;
    margin: 0;
    padding: 0;
    display: grid;
    gap: 4px;
    max-height: 280px;
    overflow: auto;
    justify-self: stretch;
    font-size: 14px;
  }

  .log li {
    display: grid;
    grid-template-columns: 112px minmax(0, 1fr);
    gap: 10px;
  }

  .when {
    color: var(--m-ink-3);
    font-variant-numeric: tabular-nums;
  }

  /* One column: the next step, the village, the short cards and the tools, then the list of everyone. */
  @media (max-width: 719px) {
    /* The name keeps the pencil's room beside it, and the pencil takes none of its own: it stays with the last word. */
    .pn > span:has(> .pen) {
      padding-right: 22px;
    }

    .pen {
      display: inline-block;
      margin: 0 -22px 0 7px;
      vertical-align: -2px;
    }
  }

  @media (max-width: 959px) {
    .cols {
      display: flex;
      flex-direction: column;
      align-items: stretch;
      gap: 18px;
    }
    .left,
    .right {
      display: contents;
    }
    .o-people {
      order: 1;
    }
  }

  @media (max-width: 559px) {
    main {
      padding: 16px max(16px, env(safe-area-inset-right)) 48px max(16px, env(safe-area-inset-left));
    }
    .add {
      grid-template-columns: minmax(0, 1fr);
    }
    .add-acts {
      padding-top: 0;
    }
    .two,
    .how-set {
      grid-template-columns: minmax(0, 1fr);
    }
    .chip {
      display: none;
    }
  }
</style>
