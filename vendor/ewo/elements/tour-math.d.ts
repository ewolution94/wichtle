export interface Box {
    x: number;
    y: number;
    w: number;
    h: number;
}
export interface Size {
    w: number;
    h: number;
}
/**
 * The card's top left corner. Beside the target, on the side with the most room to spare, centred on it as far
 * as the screen allows. A target that leaves no side free (a canvas) gets the card inside it, at the
 * bottom; no target, the middle of the screen.
 */
export declare function placeCard(target: Box | null, card: Size, view: Size, gap?: number, margin?: number): {
    x: number;
    y: number;
};
/**
 * The shade over the page with a hole for the target, as a clip-path. Always ten points, so it can
 * travel from one step to the next; without a target the hole closes in the middle of the screen.
 */
export declare function shadeClip(target: Box | null, view: Size, pad: number): string;
