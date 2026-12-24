import { EwoElement as e, css as t, define as n, onPageLanguage as r, pageLanguage as i } from "./base.js";
import { lastInputWasKey as a, letGo as o, openerNow as s, returnFocus as c, trackInput as l } from "./modal-focus.js";
import { placeCard as u, shadeClip as d } from "./tour-math.js";
//#region packages/elements/src/tour.ts
var f = {
	en: {
		next: "Next",
		back: "Back",
		done: "Done",
		skip: "Skip",
		step: (e, t) => `${e} of ${t}`
	},
	de: {
		next: "Weiter",
		back: "Zurück",
		done: "Fertig",
		skip: "Überspringen",
		step: (e, t) => `${e} von ${t}`
	}
}, p = 6, m = 3e3, h = 250, g = t`
  :host { display: contents; }

  dialog {
    position: fixed;
    inset: 0;
    width: 100%;
    max-width: 100%;
    height: 100%;
    max-height: 100%;
    margin: 0;
    padding: 0;
    border: 0;
    background: none;
    color: var(--ewo-fg);
    overflow: hidden;
  }
  dialog:focus { outline: none; }
  dialog::backdrop { background: none; }
  dialog[open] { animation: fade 220ms var(--ewo-ease); }
  dialog.closing { animation: fade 180ms var(--ewo-ease) reverse forwards; }
  @keyframes fade { from { opacity: 0; } }

  .shade {
    position: absolute;
    inset: 0;
    background: var(--ewo-tour-shade, oklch(0.15 0.02 265 / 0.5));
    -webkit-backdrop-filter: blur(2.5px);
    backdrop-filter: blur(2.5px);
  }
  .ring {
    position: absolute;
    inset: 0 auto auto 0;
    border: 2px solid var(--ewo-tour-ring, var(--ewo-accent));
    border-radius: var(--ewo-tour-ring-radius, 4px);
    box-shadow: 0 0 0 4px color-mix(in oklab, var(--ewo-tour-ring, var(--ewo-accent)) 28%, transparent);
    pointer-events: none;
  }
  .ring[hidden] { display: none; }
  .card {
    position: absolute;
    inset: 0 auto auto 0;
    width: min(23rem, calc(100vw - 32px));
    max-height: calc(100dvh - 32px);
    overflow-y: auto;
    padding: var(--ewo-space-5) var(--ewo-space-5) var(--ewo-space-4);
    border: 1px solid var(--ewo-line);
    border-radius: var(--ewo-r-lg, 14px);
    background: var(--ewo-bg-raised);
    box-shadow: var(--ewo-highlight), var(--ewo-shadow);
  }
  /* Only once the first step stands: it doesn't fly in from the corner. */
  .moving .shade { transition: clip-path 300ms var(--ewo-ease-io); }
  .moving .ring { transition: translate 300ms var(--ewo-ease-io), width 300ms var(--ewo-ease-io), height 300ms var(--ewo-ease-io); }
  .moving .card { transition: translate 300ms var(--ewo-ease-io); }
  @media (prefers-reduced-motion: reduce) {
    .moving .shade, .moving .ring, .moving .card { transition: none; }
  }

  ::slotted(*) { display: none; }
  ::slotted([data-current]) { display: block; }

  footer { display: flex; align-items: center; gap: var(--ewo-space-2); margin-top: var(--ewo-space-4); }
  .count { margin-right: auto; font-size: var(--ewo-text-sm); font-variant-numeric: tabular-nums; color: var(--ewo-fg-2); }
  button {
    min-height: 36px;
    padding: 0 var(--ewo-space-3);
    border-radius: var(--ewo-tour-button-radius, 999px);
    font-size: var(--ewo-text-sm);
    font-weight: 600;
    color: var(--ewo-fg-2);
  }
  button:hover { color: var(--ewo-fg); }
  .next { background: var(--ewo-accent); color: var(--ewo-accent-ink); padding: 0 var(--ewo-space-4); }
  .next:hover { color: var(--ewo-accent-ink); filter: brightness(1.06); }
  button[hidden] { display: none; }
  @media (pointer: coarse) { button { min-height: 44px; } }
  .live { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
`, _ = class extends e {
	static styles = [g];
	static observedAttributes = [
		"open",
		"label",
		"next-label",
		"back-label",
		"done-label",
		"skip-label"
	];
	#e;
	#t;
	#n;
	#r;
	#i;
	#a;
	#o;
	#s;
	#c;
	#l;
	#u = 0;
	#d = 0;
	#f = null;
	#p;
	#m = !1;
	#h = null;
	#g;
	constructor() {
		super(), this.root.innerHTML = "\n      <dialog part=\"dialog\" tabindex=\"-1\" autofocus>\n        <div class=\"shade\" part=\"shade\"></div>\n        <div class=\"ring\" part=\"ring\" hidden></div>\n        <div class=\"card\" part=\"card\">\n          <slot></slot>\n          <p class=\"live\" aria-live=\"polite\"></p>\n          <footer>\n            <span class=\"count\"></span>\n            <button class=\"skip\" part=\"skip\" type=\"button\"></button>\n            <button class=\"back\" part=\"back\" type=\"button\"></button>\n            <button class=\"next\" part=\"next\" type=\"button\"></button>\n          </footer>\n        </div>\n      </dialog>";
		let e = (e) => this.root.querySelector(e);
		this.#e = e("dialog"), this.#t = e(".shade"), this.#n = e(".ring"), this.#r = e(".card"), this.#i = e("slot"), this.#a = e(".count"), this.#o = e(".skip"), this.#s = e(".back"), this.#c = e(".next"), this.#l = e(".live"), this.#p = new ResizeObserver(() => this.#w()), this.#e.addEventListener("cancel", (e) => {
			e.preventDefault(), this.#T();
		}), this.#e.addEventListener("animationend", (e) => {
			this.#m && e.target === this.#e && this.#D();
		}), this.#e.addEventListener("keydown", (e) => {
			if (e.key === "ArrowRight") this.goTo(this.#u + 1);
			else if (e.key === "ArrowLeft") this.goTo(this.#u - 1);
			else return;
			e.preventDefault();
		});
		for (let e of ["keydown", "keyup"]) this.addEventListener(e, (e) => e.stopPropagation());
		this.#o.addEventListener("click", () => this.#T()), this.#s.addEventListener("click", () => this.goTo(this.#u - 1)), this.#c.addEventListener("click", () => {
			if (this.#u < this.#_().length - 1) return this.goTo(this.#u + 1);
			this.emit("done"), this.close();
		}), this.#i.addEventListener("slotchange", () => this.#v());
	}
	connectedCallback() {
		l(), this.#g = r(() => this.#v()), this.#v(), this.#E();
	}
	disconnectedCallback() {
		this.#g?.(), this.#C();
	}
	attributeChangedCallback(e) {
		e === "label" ? this.#e.setAttribute("aria-label", this.getAttribute("label") ?? "") : e === "open" ? this.isConnected && this.#E() : this.#v();
	}
	get open() {
		return this.flag("open");
	}
	set open(e) {
		this.flag("open", e);
	}
	get step() {
		return this.#u;
	}
	show() {
		this.open = !0;
	}
	close() {
		this.open = !1;
	}
	goTo(e) {
		e !== this.#u && this.#_()[e] && (this.#u = e, this.#y());
	}
	#_() {
		return this.#i.assignedElements();
	}
	#v() {
		let e = f[i()], t = this.#_();
		this.#u = Math.min(this.#u, Math.max(0, t.length - 1));
		let n = this.#u >= t.length - 1;
		t.forEach((e, t) => e.toggleAttribute("data-current", t === this.#u)), this.#a.textContent = t.length > 1 ? e.step(this.#u + 1, t.length) : "", this.#o.textContent = this.getAttribute("skip-label") ?? e.skip, this.#o.hidden = n, this.#s.textContent = this.getAttribute("back-label") ?? e.back, this.#s.hidden = this.#u === 0, this.#c.textContent = n ? this.getAttribute("done-label") ?? e.done : this.getAttribute("next-label") ?? e.next, this.#e.open && this.#w();
	}
	#y() {
		let e = this.#_()[this.#u];
		this.#v(), this.emit("step", {
			index: this.#u,
			key: e?.dataset.key ?? ""
		}), this.#l.textContent = e?.textContent?.trim().replace(/\s+/g, " ") ?? "", this.#b(e?.dataset.target);
	}
	#b(e) {
		if (this.#C(), !e) return this.#w();
		let t = performance.now(), n = "", r = t, i = !1, a = () => {
			let o = performance.now(), s = document.querySelector(e), c = s && v(s);
			if (c) {
				i || (i = !0, (c.y < 0 || c.y + c.h > innerHeight) && c.h < innerHeight && s.scrollIntoView({
					block: "center",
					inline: "nearest"
				}));
				let e = `${c.x} ${c.y} ${c.w} ${c.h}`;
				if (e !== n) n = e, r = o, this.#f = s, this.#w();
				else if (o - r > h) return this.#S();
			} else if (o - t > m) return this.#w();
			this.#d = requestAnimationFrame(a);
		};
		a();
	}
	#x = () => {
		cancelAnimationFrame(this.#d), this.#d = requestAnimationFrame(() => this.#w());
	};
	#S() {
		this.#f && this.#p.observe(this.#f), addEventListener("resize", this.#x), addEventListener("scroll", this.#x, !0);
	}
	#C() {
		cancelAnimationFrame(this.#d), this.#p.disconnect(), removeEventListener("resize", this.#x), removeEventListener("scroll", this.#x, !0), this.#f = null;
	}
	#w() {
		let e = {
			w: innerWidth,
			h: innerHeight
		}, t = this.#f?.isConnected ? v(this.#f) : null;
		this.#t.style.clipPath = d(t, e, p), this.#n.hidden = !t, t && (this.#n.style.translate = `${t.x - p}px ${t.y - p}px`, this.#n.style.width = `${t.w + 12}px`, this.#n.style.height = `${t.h + 12}px`);
		let n = u(t, {
			w: this.#r.offsetWidth,
			h: this.#r.offsetHeight
		}, e);
		this.#r.style.translate = `${Math.round(n.x)}px ${Math.round(n.y)}px`;
	}
	#T() {
		this.emit("cancel", void 0, !0) && this.close();
	}
	#E() {
		let e = this.#e;
		this.open && !e.open ? (this.#m = !1, e.classList.remove("closing", "moving"), l(), this.#h = s(), e.showModal(), this.#u = 0, this.#y(), requestAnimationFrame(() => requestAnimationFrame(() => e.classList.add("moving")))) : !this.open && e.open && !this.#m && (this.#m = !0, this.#C(), e.classList.add("closing"), setTimeout(() => this.#m && this.#D(), 400));
	}
	#D() {
		this.#m = !1, this.#e.classList.remove("closing", "moving");
		let e = !a();
		e && o(this, this.root, this.#e), this.#e.open && this.#e.close();
		let t = this.#h;
		this.#h = null, c(t, this.#e, e), this.emit("close");
	}
};
function v(e) {
	let t = e.getBoundingClientRect();
	return t.width > 0 && t.height > 0 ? {
		x: t.x,
		y: t.y,
		w: t.width,
		h: t.height
	} : null;
}
n("ewo-tour", _);
function y(e) {
	let t = (e, t) => {
		try {
			return e();
		} catch {
			return t;
		}
	};
	return {
		wanted: () => t(() => localStorage.getItem(e) === null, !1),
		answered: () => t(() => localStorage.setItem(e, "1"), void 0),
		handOver: () => t(() => sessionStorage.setItem(e, "start"), void 0),
		takeOver: () => t(() => {
			let t = sessionStorage.getItem(e) === "start";
			return sessionStorage.removeItem(e), t;
		}, !1)
	};
}
//#endregion
export { _ as EwoTour, y as tourMemory };
