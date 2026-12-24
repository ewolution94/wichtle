import { EwoElement } from './base';
/**
 * A walk through the real screen: one part lit at a time, with a card beside it.
 *
 * @tagname ewo-tour
 * @attr {boolean} open
 * @attr {string} label - Accessible name of the tour.
 * @attr {string} next-label - Instead of "Next".
 * @attr {string} back-label - Instead of "Back".
 * @attr {string} done-label - The last step's button, instead of "Done".
 * @attr {string} skip-label - Instead of "Skip".
 * @slot - The steps, one child each: `data-target` (a selector on the page) and `data-key` (named in `step`).
 * @fires step - A step is about to be shown; `detail.index`, `detail.key`.
 * @fires cancel - Cancelable: Escape or Skip asked to close.
 * @fires done - The last step's button was pressed.
 * @fires close - After it has closed; put back what the steps changed.
 * @csspart dialog
 * @csspart shade
 * @csspart ring
 * @csspart card
 * @csspart skip
 * @csspart back
 * @csspart next
 * @cssprop --ewo-tour-shade
 * @cssprop --ewo-tour-ring
 * @cssprop --ewo-tour-ring-radius
 * @cssprop --ewo-tour-button-radius
 */
export declare class EwoTour extends EwoElement {
    #private;
    static styles: CSSStyleSheet[];
    static observedAttributes: string[];
    constructor();
    connectedCallback(): void;
    disconnectedCallback(): void;
    attributeChangedCallback(name: string): void;
    get open(): boolean;
    set open(v: boolean);
    /** The step shown, from 0. */
    get step(): number;
    show(): void;
    close(): void;
    /** Goes to a step; past either end, nothing happens. */
    goTo(index: number): void;
}
/**
 * What a device remembers about a tour. Without storage nobody is asked, and a handover is lost.
 *
 * `key` is the app's own ("planum:tour").
 */
export declare function tourMemory(key: string): {
    /** Whether to offer it: nobody has taken or declined it here yet. */
    wanted: () => boolean;
    /** Taken or declined: don't ask again. */
    answered: () => void;
    /** Before going to the page the tour is on, from one that hasn't got it. */
    handOver: () => void;
    /** There: true once if it was handed over. */
    takeOver: () => boolean;
};
declare global {
    interface HTMLElementTagNameMap {
        'ewo-tour': EwoTour;
    }
}
