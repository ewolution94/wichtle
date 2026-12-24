import { EwoElement as e, css as t, define as n, onPageLanguage as r, pageLanguage as i } from "./base.js";
//#region packages/elements/src/tour-offer.ts
var a = {
	en: {
		start: "Show me",
		later: "Not now"
	},
	de: {
		start: "Zeig’s mir",
		later: "Nicht jetzt"
	}
}, o = t`
  :host {
    position: fixed;
    right: var(--ewo-tour-offer-right, 16px);
    bottom: var(--ewo-tour-offer-bottom, calc(16px + env(safe-area-inset-bottom)));
    z-index: var(--ewo-tour-offer-z, 50);
    display: block;
    width: min(20rem, calc(100vw - 32px));
    padding: var(--ewo-space-4);
    border: 1px solid var(--ewo-line);
    border-radius: var(--ewo-r-lg, 14px);
    background: var(--ewo-bg-raised);
    color: var(--ewo-fg);
    box-shadow: var(--ewo-highlight), var(--ewo-shadow);
    animation: rise 280ms var(--ewo-ease);
  }
  @keyframes rise { from { opacity: 0; translate: 0 8px; } }
  @media (prefers-reduced-motion: reduce) { :host { animation: none; } }
  p { margin: 0; }
  .heading { font-weight: 650; }
  .text { margin-top: 2px; font-size: var(--ewo-text-sm); line-height: 1.45; color: var(--ewo-fg-2); }
  .actions { display: flex; gap: var(--ewo-space-2); margin-top: var(--ewo-space-3); }
  button {
    min-height: 36px;
    padding: 0 var(--ewo-space-4);
    border-radius: var(--ewo-tour-button-radius, 999px);
    font-size: var(--ewo-text-sm);
    font-weight: 600;
  }
  .start { background: var(--ewo-accent); color: var(--ewo-accent-ink); }
  .later { color: var(--ewo-fg-2); }
  .later:hover { color: var(--ewo-fg); }
  @media (pointer: coarse) { button { min-height: 44px; } }
`, s = class extends e {
	static styles = [o];
	static observedAttributes = [
		"heading",
		"start-label",
		"later-label"
	];
	#e;
	constructor() {
		super(), this.root.innerHTML = "\n      <p class=\"heading\" id=\"heading\"></p>\n      <p class=\"text\"><slot></slot></p>\n      <div class=\"actions\">\n        <button class=\"start\" part=\"start\" type=\"button\"></button>\n        <button class=\"later\" part=\"later\" type=\"button\"></button>\n      </div>", this.root.querySelector(".start").addEventListener("click", () => this.emit("start")), this.root.querySelector(".later").addEventListener("click", () => this.emit("later"));
	}
	connectedCallback() {
		this.hasAttribute("role") || this.setAttribute("role", "region"), this.#e = r(() => this.#t()), this.#t();
	}
	disconnectedCallback() {
		this.#e?.();
	}
	attributeChangedCallback() {
		this.#t();
	}
	#t() {
		let e = a[i()], t = this.getAttribute("heading") ?? "";
		this.root.querySelector(".heading").textContent = t, this.setAttribute("aria-label", t), this.root.querySelector(".start").textContent = this.getAttribute("start-label") ?? e.start, this.root.querySelector(".later").textContent = this.getAttribute("later-label") ?? e.later;
	}
};
n("ewo-tour-offer", s);
//#endregion
export { s as EwoTourOffer };
