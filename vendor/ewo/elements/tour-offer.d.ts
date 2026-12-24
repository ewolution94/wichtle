import { EwoElement } from './base';
/**
 * A small card in the corner that offers a tour (or anything else worth one question).
 *
 * @tagname ewo-tour-offer
 * @attr {string} heading
 * @attr {string} start-label - Instead of "Show me".
 * @attr {string} later-label - Instead of "Not now".
 * @slot - What's offered, in a line.
 * @fires start - Yes.
 * @fires later - Not now. The app takes the card away after either.
 * @cssprop --ewo-tour-offer-right
 * @cssprop --ewo-tour-offer-bottom
 * @cssprop --ewo-tour-offer-z
 */
export declare class EwoTourOffer extends EwoElement {
    #private;
    static styles: CSSStyleSheet[];
    static observedAttributes: string[];
    constructor();
    connectedCallback(): void;
    disconnectedCallback(): void;
    attributeChangedCallback(): void;
}
declare global {
    interface HTMLElementTagNameMap {
        'ewo-tour-offer': EwoTourOffer;
    }
}
