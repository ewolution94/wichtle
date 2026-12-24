//#region packages/elements/src/tour-math.ts
var e = (e, t, n) => Math.max(t, Math.min(Math.max(t, n), e));
function t(t, n, r, i = 16, a = 16) {
	let o = r.w - n.w - a, s = r.h - n.h - a, c = {
		x: e((r.w - n.w) / 2, a, o),
		y: e((r.h - n.h) / 2, a, s)
	};
	if (!t) return c;
	let l = e(t.x + t.w / 2 - n.w / 2, a, o), u = e(t.y + t.h / 2 - n.h / 2, a, s), d = n.w + i + a, f = n.h + i + a, p = [
		{
			spare: r.w - (t.x + t.w) - d,
			at: {
				x: t.x + t.w + i,
				y: u
			}
		},
		{
			spare: t.x - d,
			at: {
				x: t.x - i - n.w,
				y: u
			}
		},
		{
			spare: r.h - (t.y + t.h) - f,
			at: {
				x: l,
				y: t.y + t.h + i
			}
		},
		{
			spare: t.y - f,
			at: {
				x: l,
				y: t.y - i - n.h
			}
		}
	].filter((e) => e.spare >= 0);
	return p.length ? p.reduce((e, t) => t.spare > e.spare ? t : e).at : {
		x: l,
		y: e(t.y + t.h - n.h - i, a, s)
	};
}
function n(e, t, n) {
	let r = e ? {
		x: e.x - n,
		y: e.y - n,
		w: e.w + 2 * n,
		h: e.h + 2 * n
	} : {
		x: t.w / 2,
		y: t.h / 2,
		w: 0,
		h: 0
	}, [i, a, o, s] = [
		r.x,
		r.y,
		r.x + r.w,
		r.y + r.h
	].map((e) => `${Math.round(e * 10) / 10}px`);
	return `polygon(0px 0px, 0px 100%, ${i} 100%, ${i} ${a}, ${o} ${a}, ${o} ${s}, ${i} ${s}, ${i} 100%, 100% 100%, 100% 0px)`;
}
//#endregion
export { t as placeCard, n as shadeClip };
