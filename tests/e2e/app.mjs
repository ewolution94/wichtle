// What Folio's runner needs to know about Wichtle (folio/e2e/README.md). From development/:
//   node folio/e2e/run.mjs wichtle [--grep words]
// The workflows, start to finish, are in run.mjs beside it, Wichtle's own from before.
import assert from 'node:assert/strict';

const JSON_BODY = { 'content-type': 'application/json' };
const inDays = (n) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);
const CODE = 'mistletoe';
let visitor = 0;

const field = (page, label) => page.getByLabel(label, { exact: true }).filter({ visible: true });
const kept = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('wichtle:groups') ?? '[]'));

export default {
  start: { env: ({ data }) => ({ WICHTLE_DATA: data, WICHTLE_PRACTICE_PACE: '60' }) },
  async setup({ base }) {
    const post = async (path, body = {}) => {
      const res = await fetch(`${base}/api${path}`, { method: 'POST', headers: { ...JSON_BODY, 'cf-connecting-ip': `10.1.${process.pid % 250}.${++visitor}` }, body: JSON.stringify(body) });
      return { status: res.status, body: res.status === 204 ? null : await res.json() };
    };
    const get = async (path, headers) => (await fetch(`${base}/api${path}`, { headers })).json();
    const make = async (extra = {}) =>
      (await post('/groups', { name: 'E2E party', party: inDays(14), time: '18:30', place: 'The kitchen', budget: 2000, lang: 'en', host: { name: 'Anna', joins: true }, names: ['Ben', 'Carla', 'David'], code: CODE, ...extra })).body;
    const idOf = async (group, name) => (await get(`/g/${group}`)).people.find((p) => p.name === name).id;
    const claim = async (group, name) => (await post(`/g/${group}/claim`, { id: await idOf(group, name) })).body.me;
    const open = await make();
    const drawn = await make();
    const ben = await claim(drawn.group, 'Ben');
    await post(`/p/${ben}/me`, { wishes: [{ t: 'A good book', l: 'https://example.org/book' }], not: ['No mugs'], handover: 'post', address: 'Ben Example\nMain Street 1' });
    await post(`/h/${drawn.host}/draw`);
    await post(`/p/${drawn.me}/reveal`);
    return { post, get, make, claim, idOf, open, drawn, ben };
  },
  align: ['header .in', 'main'],
  pages: [
    { name: 'home', path: '/', ready: 'main h1' },
    { name: 'new group', path: '/new', ready: 'main form' },
    { name: 'group', path: (d) => `/g/${d.open.group}`, ready: 'main h1', offline: false },
    { name: 'host', path: (d) => `/h/${d.open.host}`, ready: '.linkrow code', offline: false },
    { name: 'host after the draw', path: (d) => `/h/${d.drawn.host}`, ready: 'main table', offline: false },
    { name: 'person', path: (d) => `/p/${d.ben}`, ready: 'main h1', offline: false },
  ],
  storage: [
    {
      key: 'wichtle:groups',
      value: ({ open, drawn } = {}) => [
        { group: open?.group ?? 'g', name: 'E2E party', party: '2027-01-10', host: open?.host ?? 'h', me: open?.me ?? 'm', meName: 'Anna', seen: 1 },
        { group: drawn?.group ?? 'k', name: 'Office', party: '2027-01-12', me: drawn?.me ?? 'n', meName: 'Anna', seen: 2 },
      ],
      id: (r) => r?.group,
      told: '.unkept',
      precious: true, // the links are the only way back
      save: async (page, t) => {
        await page.goto(`${t.base}/h/${t.data.open.host}`);
        await page.locator('.linkrow code').first().waitFor();
        await page.goto(t.base);
        await page.locator('main h1').waitFor();
      },
    },
  ],

  // The people's table scrolls sideways inside its card on a phone (a tap on the row opens what Edit opens).
  layoutSkip: ['.o-people table *'],

  tests: {
    'a browser that keeps nothing: the host and a person are told, with their link to copy': async (t) => {
      const page = await t.page(t.PHONE ?? t.DESK);
      await page.addInitScript(() => {
        Object.defineProperty(window, 'localStorage', { get: () => { throw new DOMException('no', 'SecurityError'); } });
        Object.defineProperty(navigator, 'clipboard', { value: { writeText: async (text) => void (window.copied = text) } });
      });
      for (const path of [`/h/${t.data.open.host}`, `/p/${t.data.ben}`]) {
        await page.goto(t.base + path);
        await page.getByRole('button', { name: /^(Copy the link|Link kopieren)$/ }).click();
        await t.until(() => page.evaluate(() => window.copied).then((url) => url === t.base + path), `${path} copied`);
      }
    },
    'two tabs: the links to one group stay when the other tab opens another': async (t) => {
      const one = await t.page(t.DESK);
      await one.goto(t.base);
      await one.locator('main h1').waitFor();
      const [a, b] = [await t.data.make(), await t.data.make()];
      const two = await one.context().newPage();
      await two.goto(`${t.base}/h/${a.host}`);
      await two.locator('.linkrow code').first().waitFor();
      // The first tab read the list before any of that.
      await one.evaluate((path) => (history.pushState(null, '', path), dispatchEvent(new PopStateEvent('popstate'))), `/h/${b.host}`);
      await one.locator('.linkrow code').first().waitFor();
      await one.waitForTimeout(150);
      const list = await kept(one);
      assert.ok(list.some((k) => k.host === a.host), "the other tab's host link is gone");
      assert.ok(list.some((k) => k.host === b.host));
    },
    'a claim whose answer never arrives: a second tap still gets the person in': async (t) => {
      t.quiet(/claim|ERR_FAILED|Load failed|access control/);
      const { group, host } = await t.data.make();
      const page = await t.page(t.PHONE);
      await page.goto(`${t.base}/g/${group}`);
      let lost = 0;
      await page.route('**/claim', async (route) => {
        if (lost++) return route.continue();
        await route.fetch();
        await route.abort();
      });
      const tap = async () => {
        await page.getByRole('button', { name: /^Ben/ }).click();
        await page.getByRole('button', { name: "Yes, I'm Ben" }).click();
      };
      await tap();
      await t.until(async () => (await t.data.get(`/h/${host}`)).people.find((p) => p.name === 'Ben').joined, 'the claim on the server');
      await page.waitForTimeout(600);
      if (!page.url().includes('/p/')) await tap();
      await page.waitForURL(/\/p\//, { timeout: 4000 });
      await page.getByRole('heading', { name: /Hi Ben/ }).waitFor();
    },
    'adding myself, the answer lost: a second try gets me in, once': async (t) => {
      t.quiet(/join|ERR_FAILED|Load failed|access control/);
      const { group, host } = await t.data.make();
      const page = await t.page(t.PHONE);
      await page.goto(`${t.base}/g/${group}`);
      let lost = 0;
      await page.route('**/join', async (route) => {
        if (lost++) return route.continue();
        await route.fetch();
        await route.abort();
      });
      await page.getByRole('button', { name: 'Add my name' }).click();
      await field(page, 'Your name').fill('Elif');
      await page.getByRole('button', { name: 'Join', exact: true }).click();
      await page.waitForTimeout(700);
      if (!page.url().includes('/p/')) await page.getByRole('button', { name: 'Join', exact: true }).click();
      await page.waitForURL(/\/p\//, { timeout: 4000 });
      assert.equal((await t.data.get(`/h/${host}`)).people.filter((p) => p.name === 'Elif').length, 1);
    },
    'a new host link whose answer is lost: the host still gets back in': async (t) => {
      t.quiet(/rekey|ERR_FAILED|Load failed|access control|404/);
      const { host } = await t.data.make();
      const page = await t.page(t.DESK);
      await page.goto(`${t.base}/h/${host}`);
      await page.locator('.linkrow code').first().waitFor();
      await page.route('**/rekey', async (route) => {
        await route.fetch();
        await route.abort();
      });
      await page.getByRole('button', { name: /^Your host link/ }).click();
      await page.getByRole('button', { name: 'Make a new host link' }).click();
      await page.getByRole('button', { name: 'Make a new link', exact: true }).click();
      await page.waitForTimeout(2500);
      const [entry] = await kept(page);
      assert.ok(entry?.host, 'no host link left on this device');
      assert.equal((await t.data.get(`/h/${entry.host}`)).kind, 'h', 'the link this device kept is dead');
    },
    'two wishes added quickly on a slow line: both are kept': async (t) => {
      const { group } = await t.data.make();
      const ben = await t.data.claim(group, 'Ben');
      const page = await t.page(t.PHONE);
      await page.goto(`${t.base}/p/${ben}`);
      await page.getByRole('button', { name: 'Add my wishes' }).click();
      await page.route('**/me', async (route) => {
        await new Promise((r) => setTimeout(r, 500));
        await route.continue();
      });
      for (const wish of ['Socks', 'A candle', 'Tea']) {
        await field(page, 'A wish').fill(wish);
        await field(page, 'A wish').press('Enter');
      }
      await page.waitForTimeout(2300);
      assert.deepEqual((await t.data.get(`/p/${ben}`)).me.wishes.map((w) => w.t), ['Socks', 'A candle', 'Tea']);
    },
    "a tap on a person's row opens the person, Edit out of sight or not": async (t) => {
      const { host } = await t.data.make();
      const page = await t.page({ ...t.PHONE, hasTouch: true });
      await page.goto(`${t.base}/h/${host}`);
      const row = page.locator('.o-people tbody tr', { hasText: 'Carla' });
      await row.locator('.pen').waitFor();
      await row.getByText('Carla').tap();
      const name = page.getByLabel('Name', { exact: false }).filter({ visible: true });
      await page.getByRole('button', { name: /remove/i }).filter({ visible: true }).first().waitFor();
      assert.equal(await name.last().inputValue(), 'Carla');
      await page.keyboard.press('Escape');
      await page.locator('ewo-sheet[open]').waitFor({ state: 'detached' });
      await row.getByRole('button', { name: 'Edit' }).click();
      await page.locator('ewo-sheet[open]').waitFor({ state: 'attached' });
    },
    "the party's details: a tap outside asks before it drops what was typed": async (t) => {
      const { host } = await t.data.make();
      const page = await t.page(t.PHONE);
      await page.goto(`${t.base}/h/${host}`);
      const open = () => page.locator('.o-party').getByRole('button', { name: 'Edit' }).click();
      const place = field(page, 'Where');
      const gone = () => page.locator('ewo-sheet[open]').waitFor({ state: 'detached', timeout: 3000 });
      const outside = () => page.mouse.click(195, 12);
      await open();
      await place.waitFor();
      await page.waitForTimeout(400);
      await outside(); // nothing changed: it just closes
      await gone();
      await page.waitForTimeout(500);
      await open();
      await place.fill('The rooftop');
      await outside();
      await page.getByRole('button', { name: 'Keep editing' }).click();
      assert.equal(await place.inputValue(), 'The rooftop');
      // Escape again and again: the browser closes the dialog itself at some point, the words stay.
      for (let i = 0; i < 5; i++) await page.keyboard.press('Escape').then(() => page.waitForTimeout(120));
      const keep = page.getByRole('button', { name: 'Keep editing' });
      if (await keep.isVisible()) await keep.click();
      assert.equal(await place.inputValue(), 'The rooftop');
      // Dragged down by its grip, it asks and slides back up.
      const grip = await page.evaluate(() => { const s = [...document.querySelectorAll('ewo-sheet[open]')].at(-1); const b = s.shadowRoot.querySelector('.grip').getBoundingClientRect(); return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; });
      await page.evaluate(({ x, y }) => {
        const g = [...document.querySelectorAll('ewo-sheet[open]')].at(-1).shadowRoot.querySelector('.grip');
        g.setPointerCapture = () => {};
        for (const [type, dy] of [['pointerdown', 0], ['pointermove', 200], ['pointerup', 200]]) g.dispatchEvent(new PointerEvent(type, { pointerType: 'touch', pointerId: 5, clientX: x, clientY: y + dy, bubbles: true, composed: true }));
      }, grip);
      await keep.waitFor();
      await page.waitForTimeout(500);
      assert.ok(await page.evaluate(() => [...document.querySelectorAll('ewo-sheet[open]')].at(-1).shadowRoot.querySelector('dialog').getBoundingClientRect().bottom <= innerHeight + 1), 'the sheet stays down');
      await page.getByRole('button', { name: 'Close without saving' }).click();
      await gone();
      await page.waitForTimeout(500);
      await open();
      assert.equal(await place.inputValue(), 'The kitchen');
    },
    'a wish typed without a connection stays on screen and is sent once there is one': async (t) => {
      t.quiet(/\/me|ERR_FAILED|Load failed|access control/);
      const { group } = await t.data.make();
      const ben = await t.data.claim(group, 'Ben');
      const page = await t.page(t.PHONE);
      await page.goto(`${t.base}/p/${ben}`);
      await page.getByRole('button', { name: 'Add my wishes' }).click();
      await page.route('**/me', (route) => route.abort());
      await field(page, 'A wish').fill('Written in a tunnel');
      await field(page, 'A wish').press('Enter');
      await page.waitForTimeout(700);
      assert.ok(await page.locator('ewo-sheet[open] .wl').getByText('Written in a tunnel').isVisible(), 'the wish is gone from the page');
      await page.unroute('**/me');
      await t.until(async () => (await t.data.get(`/p/${ben}`)).me.wishes.length === 1, 'the wish saved', 6000);
    },
    'a wish the server refuses is back in the field': async (t) => {
      t.quiet(/400/);
      const { group } = await t.data.make();
      const ben = await t.data.claim(group, 'Ben');
      const page = await t.page(t.PHONE);
      await page.goto(`${t.base}/p/${ben}`);
      await page.getByRole('button', { name: 'Add my wishes' }).click();
      await field(page, 'A wish').fill('Scarf https://[');
      await field(page, 'A wish').press('Enter');
      await t.until(async () => (await field(page, 'A wish').inputValue()) === 'Scarf https://[', 'the words in the field');
    },
    'a wish typed and "Done" instead of "Add" is saved': async (t) => {
      const { group } = await t.data.make();
      const ben = await t.data.claim(group, 'Ben');
      const page = await t.page(t.PHONE);
      await page.goto(`${t.base}/p/${ben}`);
      await page.getByRole('button', { name: 'Add my wishes' }).click();
      await field(page, 'A wish').fill('A plant');
      await page.getByRole('button', { name: 'Done' }).click();
      await t.until(async () => (await t.data.get(`/p/${ben}`)).me.wishes.length === 1, 'the wish saved', 3000);
    },
    'a page whose first request is dropped comes back by itself': async (t) => {
      t.quiet(/api|ERR_FAILED|Load failed|access control/);
      const page = await t.page(t.PHONE);
      let drops = 0;
      await page.route(`**/api/p/${t.data.ben}`, (route) => (drops++ < 2 ? route.abort() : route.continue()));
      await page.goto(`${t.base}/p/${t.data.ben}`);
      await page.getByRole('heading', { name: /Hi Ben/ }).waitFor({ timeout: 9000 });
    },
    'the new group is still typed in after the page was thrown away, the code is not kept': async (t) => {
      const page = await t.page(t.PHONE);
      await page.goto(`${t.base}/new`);
      await field(page, 'Name of the group').fill('Office party');
      await field(page, 'Your name').fill('Anna');
      await field(page, 'Everyone else').fill('Ben\nCarla\nDavid');
      await field(page, 'Code').fill(CODE);
      await page.waitForTimeout(100);
      await page.reload();
      await field(page, 'Everyone else').waitFor();
      assert.equal(await field(page, 'Everyone else').inputValue(), 'Ben\nCarla\nDavid');
      assert.equal(await field(page, 'Name of the group').inputValue(), 'Office party');
      const stored = await page.evaluate(() => JSON.stringify([{ ...localStorage }, { ...sessionStorage }]));
      assert.ok(!stored.includes(CODE), 'the code is on the device');
      // Started: the next one begins empty.
      await field(page, 'Date').fill(inDays(20));
      await field(page, 'Code').fill(CODE);
      await page.getByRole('button', { name: 'Start the group' }).click();
      await page.waitForURL(/\/h\//);
      await page.goto(`${t.base}/new`);
      assert.equal(await field(page, 'Everyone else').inputValue(), '');
    },
    'drawn again and opened elsewhere while this page slept: it never shows the old person': async (t) => {
      const { group, host, me } = await t.data.make({ names: ['Ben', 'Carla'] });
      for (const n of ['Ben', 'Carla']) await t.data.claim(group, n);
      await t.data.post(`/h/${host}/draw`);
      const page = await t.page(t.PHONE);
      await page.goto(`${t.base}/p/${me}`);
      await page.getByRole('button', { name: /open it/ }).click();
      const heading = page.getByRole('heading', { name: /^You give to / });
      await heading.waitFor();
      const before = await heading.innerText();
      // Asleep: neither the stream nor a request gets through.
      let asleep = true;
      await page.route(`**/api/p/${me}`, async (route) => {
        while (asleep) await new Promise((r) => setTimeout(r, 50));
        await route.continue();
      });
      let now = before;
      for (let i = 0; i < 12 && now === before; i++) {
        await t.data.post(`/h/${host}/redraw`);
        now = `You give to ${(await t.data.post(`/p/${me}/reveal`)).body.recipient.name}`;
      }
      assert.notEqual(now, before);
      asleep = false;
      await t.until(async () => (await heading.innerText()) === now, 'the new person', 4000);
    },
    'a stream that goes silent is opened again': async (t) => {
      const page = await t.page(t.PHONE);
      await page.addInitScript(() => {
        window.opened = 0;
        window.EventSource = class extends EventTarget {
          static CLOSED = 2;
          readyState = 1;
          constructor() {
            super();
            window.opened++;
            queueMicrotask(() => this.dispatchEvent(new MessageEvent('v', { data: '{}' })));
          }
          close() {}
        };
      });
      await page.clock.install();
      await page.goto(`${t.base}/p/${t.data.ben}`);
      await page.locator('main h1').waitFor();
      assert.equal(await page.evaluate(() => window.opened), 1);
      await page.clock.runFor(70_000);
      assert.ok((await page.evaluate(() => window.opened)) > 1, 'nobody noticed');
    },
  },
};
