/* TỆP SINH TỰ ĐỘNG từ src/lib/studio/render.ts bằng e2e/xay-kenh-ai/render-bundle.cjs — KHÔNG sửa tay. Chỉ dùng cho trang thử e2e/xay-kenh-ai/studio-test/ (không lên web thật). */
// ../xk-ai/node_modules/mp4-muxer/build/mp4-muxer.mjs
var e = (e, t, n) => {
	if (!t.has(e)) throw TypeError("Cannot " + n);
}, t = (t, n, r) => (e(t, n, "read from private field"), r ? r.call(t) : n.get(t)), n = (e, t, n) => {
	if (t.has(e)) throw TypeError("Cannot add the same private member more than once");
	t instanceof WeakSet ? t.add(e) : t.set(e, n);
}, r = (t, n, r, i) => (e(t, n, "write to private field"), i ? i.call(t, r) : n.set(t, r), r), i = (e, n, i, a) => ({
	set _(t) {
		r(e, n, t, i);
	},
	get _() {
		return t(e, n, a);
	}
}), a = (t, n, r) => (e(t, n, "access private method"), r), o = /* @__PURE__ */ new Uint8Array(8), s = new DataView(o.buffer), c = (e) => [(e % 256 + 256) % 256], l = (e) => (s.setUint16(0, e, !1), [o[0], o[1]]), u = (e) => (s.setInt16(0, e, !1), [o[0], o[1]]), d = (e) => (s.setUint32(0, e, !1), [
	o[1],
	o[2],
	o[3]
]), f = (e) => (s.setUint32(0, e, !1), [
	o[0],
	o[1],
	o[2],
	o[3]
]), p = (e) => (s.setInt32(0, e, !1), [
	o[0],
	o[1],
	o[2],
	o[3]
]), m = (e) => (s.setUint32(0, Math.floor(e / 2 ** 32), !1), s.setUint32(4, e, !1), [
	o[0],
	o[1],
	o[2],
	o[3],
	o[4],
	o[5],
	o[6],
	o[7]
]), h = (e) => (s.setInt16(0, 256 * e, !1), [o[0], o[1]]), g = (e) => (s.setInt32(0, 2 ** 16 * e, !1), [
	o[0],
	o[1],
	o[2],
	o[3]
]), _ = (e) => (s.setInt32(0, 2 ** 30 * e, !1), [
	o[0],
	o[1],
	o[2],
	o[3]
]), v = (e, t = !1) => {
	let n = Array(e.length).fill(null).map((t, n) => e.charCodeAt(n));
	return t && n.push(0), n;
}, y = (e) => e && e[e.length - 1], b = (e) => {
	let t;
	for (let n of e) (!t || n.presentationTimestamp > t.presentationTimestamp) && (t = n);
	return t;
}, x = (e, t, n = !0) => {
	let r = e * t;
	return n ? Math.round(r) : r;
}, S = (e) => {
	let t = Math.PI / 180 * e, n = Math.cos(t), r = Math.sin(t);
	return [
		n,
		r,
		0,
		-r,
		n,
		0,
		0,
		0,
		1
	];
}, C = S(0), ee = (e) => [
	g(e[0]),
	g(e[1]),
	_(e[2]),
	g(e[3]),
	g(e[4]),
	_(e[5]),
	g(e[6]),
	g(e[7]),
	_(e[8])
], w = (e) => !e || typeof e != "object" ? e : Array.isArray(e) ? e.map(w) : Object.fromEntries(Object.entries(e).map(([e, t]) => [e, w(t)])), T = (e) => e >= 0 && e < 2 ** 32, E = (e, t, n) => ({
	type: e,
	contents: t && new Uint8Array(t.flat(10)),
	children: n
}), D = (e, t, n, r, i) => E(e, [
	c(t),
	d(n),
	r ?? []
], i), te = (e) => e.fragmented ? E("ftyp", [
	v("iso5"),
	f(512),
	v("iso5"),
	v("iso6"),
	v("mp41")
]) : E("ftyp", [
	v("isom"),
	f(512),
	v("isom"),
	e.holdsAvc ? v("avc1") : [],
	v("mp41")
]), ne = (e) => ({
	type: "mdat",
	largeSize: e
}), re = (e) => ({
	type: "free",
	size: e
}), ie = (e, t, n = !1) => E("moov", null, [
	ae(t, e),
	...e.map((e) => oe(e, t)),
	n ? Le(e) : null
]), ae = (e, t) => {
	let n = x(Math.max(0, ...t.filter((e) => e.samples.length > 0).map((e) => {
		let t = b(e.samples);
		return t.presentationTimestamp + t.duration;
	})), wt), r = Math.max(...t.map((e) => e.id)) + 1, i = !T(e) || !T(n), a = i ? m : f;
	return D("mvhd", +i, 0, [
		a(e),
		a(e),
		f(wt),
		a(n),
		g(1),
		h(1),
		Array(10).fill(0),
		ee(C),
		Array(24).fill(0),
		f(r)
	]);
}, oe = (e, t) => E("trak", null, [se(e, t), ce(e, t)]), se = (e, t) => {
	let n = b(e.samples), r = x(n ? n.presentationTimestamp + n.duration : 0, wt), i = !T(t) || !T(r), a = i ? m : f, o;
	return o = e.info.type === "video" ? typeof e.info.rotation == "number" ? S(e.info.rotation) : e.info.rotation : C, D("tkhd", +i, 3, [
		a(t),
		a(t),
		f(e.id),
		f(0),
		a(r),
		Array(8).fill(0),
		l(0),
		l(0),
		h(+(e.info.type === "audio")),
		l(0),
		ee(o),
		g(e.info.type === "video" ? e.info.width : 0),
		g(e.info.type === "video" ? e.info.height : 0)
	]);
}, ce = (e, t) => E("mdia", null, [
	le(e, t),
	ue(e.info.type === "video" ? "vide" : "soun"),
	de(e)
]), le = (e, t) => {
	let n = b(e.samples), r = x(n ? n.presentationTimestamp + n.duration : 0, e.timescale), i = !T(t) || !T(r), a = i ? m : f;
	return D("mdhd", +i, 0, [
		a(t),
		a(t),
		f(e.timescale),
		a(r),
		l(21956),
		l(0)
	]);
}, ue = (e) => D("hdlr", 0, 0, [
	v("mhlr"),
	v(e),
	f(0),
	f(0),
	f(0),
	v("mp4-muxer-hdlr", !0)
]), de = (e) => E("minf", null, [
	e.info.type === "video" ? fe() : pe(),
	me(),
	_e(e)
]), fe = () => D("vmhd", 0, 1, [
	l(0),
	l(0),
	l(0),
	l(0)
]), pe = () => D("smhd", 0, 0, [l(0), l(0)]), me = () => E("dinf", null, [he()]), he = () => D("dref", 0, 0, [f(1)], [ge()]), ge = () => D("url ", 0, 1), _e = (e) => {
	let t = e.compositionTimeOffsetTable.length > 1 || e.compositionTimeOffsetTable.some((e) => e.sampleCompositionTimeOffset !== 0);
	return E("stbl", null, [
		ve(e),
		je(e),
		Me(e),
		Ne(e),
		Pe(e),
		Fe(e),
		t ? Ie(e) : null
	]);
}, ve = (e) => D("stsd", 0, 0, [f(1)], [e.info.type === "video" ? ye(Ye[e.info.codec], e) : Oe(Ze[e.info.codec], e)]), ye = (e, t) => E(e, [
	[
		,
		,
		,
		,
		,
		,
	].fill(0),
	l(1),
	l(0),
	l(0),
	Array(12).fill(0),
	l(t.info.width),
	l(t.info.height),
	f(4718592),
	f(4718592),
	f(0),
	l(1),
	Array(32).fill(0),
	l(24),
	u(65535)
], [Xe[t.info.codec](t), t.info.decoderConfig.colorSpace ? Ce(t) : null]), be = {
	bt709: 1,
	bt470bg: 5,
	smpte170m: 6
}, xe = {
	bt709: 1,
	smpte170m: 6,
	"iec61966-2-1": 13
}, Se = {
	rgb: 0,
	bt709: 1,
	bt470bg: 5,
	smpte170m: 6
}, Ce = (e) => E("colr", [
	v("nclx"),
	l(be[e.info.decoderConfig.colorSpace.primaries]),
	l(xe[e.info.decoderConfig.colorSpace.transfer]),
	l(Se[e.info.decoderConfig.colorSpace.matrix]),
	c(!!e.info.decoderConfig.colorSpace.fullRange << 7)
]), we = (e) => e.info.decoderConfig && E("avcC", [...new Uint8Array(e.info.decoderConfig.description)]), Te = (e) => e.info.decoderConfig && E("hvcC", [...new Uint8Array(e.info.decoderConfig.description)]), Ee = (e) => {
	if (!e.info.decoderConfig) return null;
	let t = e.info.decoderConfig;
	if (!t.colorSpace) throw Error("'colorSpace' is required in the decoder config for VP9.");
	let n = t.codec.split("."), r = Number(n[1]), i = Number(n[2]), a = (Number(n[3]) << 4) + 0 + Number(t.colorSpace.fullRange);
	return D("vpcC", 1, 0, [
		c(r),
		c(i),
		c(a),
		c(2),
		c(2),
		c(2),
		l(0)
	]);
}, De = () => E("av1C", [
	129,
	0,
	0,
	0
]), Oe = (e, t) => E(e, [
	[
		,
		,
		,
		,
		,
		,
	].fill(0),
	l(1),
	l(0),
	l(0),
	f(0),
	l(t.info.numberOfChannels),
	l(16),
	l(0),
	l(0),
	g(t.info.sampleRate)
], [Qe[t.info.codec](t)]), ke = (e) => {
	let t = new Uint8Array(e.info.decoderConfig.description);
	return D("esds", 0, 0, [
		f(58753152),
		c(32 + t.byteLength),
		l(1),
		c(0),
		f(75530368),
		c(18 + t.byteLength),
		c(64),
		c(21),
		d(0),
		f(130071),
		f(130071),
		f(92307584),
		c(t.byteLength),
		...t,
		f(109084800),
		c(1),
		c(2)
	]);
}, Ae = (e) => {
	let t = 3840, n = 0, r = e.info.decoderConfig?.description;
	if (r) {
		if (r.byteLength < 18) throw TypeError("Invalid decoder description provided for Opus; must be at least 18 bytes long.");
		let e = ArrayBuffer.isView(r) ? new DataView(r.buffer, r.byteOffset, r.byteLength) : new DataView(r);
		t = e.getUint16(10, !0), n = e.getInt16(14, !0);
	}
	return E("dOps", [
		c(0),
		c(e.info.numberOfChannels),
		l(t),
		f(e.info.sampleRate),
		h(n),
		c(0)
	]);
}, je = (e) => D("stts", 0, 0, [f(e.timeToSampleTable.length), e.timeToSampleTable.map((e) => [f(e.sampleCount), f(e.sampleDelta)])]), Me = (e) => {
	if (e.samples.every((e) => e.type === "key")) return null;
	let t = [...e.samples.entries()].filter(([, e]) => e.type === "key");
	return D("stss", 0, 0, [f(t.length), t.map(([e]) => f(e + 1))]);
}, Ne = (e) => D("stsc", 0, 0, [f(e.compactlyCodedChunkTable.length), e.compactlyCodedChunkTable.map((e) => [
	f(e.firstChunk),
	f(e.samplesPerChunk),
	f(1)
])]), Pe = (e) => D("stsz", 0, 0, [
	f(0),
	f(e.samples.length),
	e.samples.map((e) => f(e.size))
]), Fe = (e) => e.finalizedChunks.length > 0 && y(e.finalizedChunks).offset >= 2 ** 32 ? D("co64", 0, 0, [f(e.finalizedChunks.length), e.finalizedChunks.map((e) => m(e.offset))]) : D("stco", 0, 0, [f(e.finalizedChunks.length), e.finalizedChunks.map((e) => f(e.offset))]), Ie = (e) => D("ctts", 0, 0, [f(e.compositionTimeOffsetTable.length), e.compositionTimeOffsetTable.map((e) => [f(e.sampleCount), f(e.sampleCompositionTimeOffset)])]), Le = (e) => E("mvex", null, e.map(Re)), Re = (e) => D("trex", 0, 0, [
	f(e.id),
	f(1),
	f(0),
	f(0),
	f(0)
]), ze = (e, t) => E("moof", null, [Be(e), ...t.map(He)]), Be = (e) => D("mfhd", 0, 0, [f(e)]), Ve = (e) => {
	let t = 0, n = 0, r = e.type === "delta";
	return n |= +r, t |= r ? 1 : 2, t << 24 | n << 16;
}, He = (e) => E("traf", null, [
	Ue(e),
	We(e),
	Ge(e)
]), Ue = (e) => {
	let t = 0;
	t |= 8, t |= 16, t |= 32, t |= 131072;
	let n = e.currentChunk.samples[1] ?? e.currentChunk.samples[0], r = {
		duration: n.timescaleUnitsToNextSample,
		size: n.size,
		flags: Ve(n)
	};
	return D("tfhd", 0, t, [
		f(e.id),
		f(r.duration),
		f(r.size),
		f(r.flags)
	]);
}, We = (e) => D("tfdt", 1, 0, [m(x(e.currentChunk.startTimestamp, e.timescale))]), Ge = (e) => {
	let t = e.currentChunk.samples.map((e) => e.timescaleUnitsToNextSample), n = e.currentChunk.samples.map((e) => e.size), r = e.currentChunk.samples.map(Ve), i = e.currentChunk.samples.map((t) => x(t.presentationTimestamp - t.decodeTimestamp, e.timescale)), a = new Set(t), o = new Set(n), s = new Set(r), c = new Set(i), l = s.size === 2 && r[0] !== r[1], u = a.size > 1, d = o.size > 1, m = !l && s.size > 1, h = c.size > 1 || [...c].some((e) => e !== 0), g = 0;
	return g |= 1, g |= 4 * l, g |= 256 * u, g |= 512 * d, g |= 1024 * m, g |= 2048 * h, D("trun", 1, g, [
		f(e.currentChunk.samples.length),
		f(e.currentChunk.offset - e.currentChunk.moofOffset || 0),
		l ? f(r[0]) : [],
		e.currentChunk.samples.map((e, a) => [
			u ? f(t[a]) : [],
			d ? f(n[a]) : [],
			m ? f(r[a]) : [],
			h ? p(i[a]) : []
		])
	]);
}, Ke = (e) => E("mfra", null, [...e.map(qe), Je()]), qe = (e, t) => D("tfra", 1, 0, [
	f(e.id),
	f(63),
	f(e.finalizedChunks.length),
	e.finalizedChunks.map((n) => [
		m(x(n.startTimestamp, e.timescale)),
		m(n.moofOffset),
		f(t + 1),
		f(1),
		f(1)
	])
]), Je = () => D("mfro", 0, 0, [f(0)]), Ye = {
	avc: "avc1",
	hevc: "hvc1",
	vp9: "vp09",
	av1: "av01"
}, Xe = {
	avc: we,
	hevc: Te,
	vp9: Ee,
	av1: De
}, Ze = {
	aac: "mp4a",
	opus: "Opus"
}, Qe = {
	aac: ke,
	opus: Ae
}, $e = class {}, et = class extends $e {
	constructor() {
		super(...arguments), this.buffer = null;
	}
}, tt = class extends $e {
	constructor(e) {
		if (super(), this.options = e, typeof e != "object") throw TypeError("StreamTarget requires an options object to be passed to its constructor.");
		if (e.onData) {
			if (typeof e.onData != "function") throw TypeError("options.onData, when provided, must be a function.");
			if (e.onData.length < 2) throw TypeError("options.onData, when provided, must be a function that takes in at least two arguments (data and position). Ignoring the position argument, which specifies the byte offset at which the data is to be written, can lead to broken outputs.");
		}
		if (e.chunked !== void 0 && typeof e.chunked != "boolean") throw TypeError("options.chunked, when provided, must be a boolean.");
		if (e.chunkSize !== void 0 && (!Number.isInteger(e.chunkSize) || e.chunkSize < 1024)) throw TypeError("options.chunkSize, when provided, must be an integer and not smaller than 1024.");
	}
}, nt = class extends $e {
	constructor(e, t) {
		if (super(), this.stream = e, this.options = t, !(e instanceof FileSystemWritableFileStream)) throw TypeError("FileSystemWritableFileStreamTarget requires a FileSystemWritableFileStream instance.");
		if (t !== void 0 && typeof t != "object") throw TypeError("FileSystemWritableFileStreamTarget's options, when provided, must be an object.");
		if (t && t.chunkSize !== void 0 && (!Number.isInteger(t.chunkSize) || t.chunkSize <= 0)) throw TypeError("options.chunkSize, when provided, must be a positive integer");
	}
}, O, k, rt = class {
	constructor() {
		this.pos = 0, n(this, O, /* @__PURE__ */ new Uint8Array(8)), n(this, k, new DataView(t(this, O).buffer)), this.offsets = /* @__PURE__ */ new WeakMap();
	}
	seek(e) {
		this.pos = e;
	}
	writeU32(e) {
		t(this, k).setUint32(0, e, !1), this.write(t(this, O).subarray(0, 4));
	}
	writeU64(e) {
		t(this, k).setUint32(0, Math.floor(e / 2 ** 32), !1), t(this, k).setUint32(4, e, !1), this.write(t(this, O).subarray(0, 8));
	}
	writeAscii(e) {
		for (let n = 0; n < e.length; n++) t(this, k).setUint8(n % 8, e.charCodeAt(n)), n % 8 == 7 && this.write(t(this, O));
		e.length % 8 != 0 && this.write(t(this, O).subarray(0, e.length % 8));
	}
	writeBox(e) {
		if (this.offsets.set(e, this.pos), e.contents && !e.children) this.writeBoxHeader(e, e.size ?? e.contents.byteLength + 8), this.write(e.contents);
		else {
			let t = this.pos;
			if (this.writeBoxHeader(e, 0), e.contents && this.write(e.contents), e.children) for (let t of e.children) t && this.writeBox(t);
			let n = this.pos, r = e.size ?? n - t;
			this.seek(t), this.writeBoxHeader(e, r), this.seek(n);
		}
	}
	writeBoxHeader(e, t) {
		this.writeU32(e.largeSize ? 1 : t), this.writeAscii(e.type), e.largeSize && this.writeU64(t);
	}
	measureBoxHeader(e) {
		return 8 + (e.largeSize ? 8 : 0);
	}
	patchBox(e) {
		let t = this.pos;
		this.seek(this.offsets.get(e)), this.writeBox(e), this.seek(t);
	}
	measureBox(e) {
		if (e.contents && !e.children) return this.measureBoxHeader(e) + e.contents.byteLength;
		{
			let t = this.measureBoxHeader(e);
			if (e.contents && (t += e.contents.byteLength), e.children) for (let n of e.children) n && (t += this.measureBox(n));
			return t;
		}
	}
};
O = /* @__PURE__ */ new WeakMap(), k = /* @__PURE__ */ new WeakMap();
var it, A, at, ot, st, ct, lt = class extends rt {
	constructor(e) {
		super(), n(this, st), n(this, it, void 0), n(this, A, /* @__PURE__ */ new ArrayBuffer(2 ** 16)), n(this, at, new Uint8Array(t(this, A))), n(this, ot, 0), r(this, it, e);
	}
	write(e) {
		a(this, st, ct).call(this, this.pos + e.byteLength), t(this, at).set(e, this.pos), this.pos += e.byteLength, r(this, ot, Math.max(t(this, ot), this.pos));
	}
	finalize() {
		a(this, st, ct).call(this, this.pos), t(this, it).buffer = t(this, A).slice(0, Math.max(t(this, ot), this.pos));
	}
};
it = /* @__PURE__ */ new WeakMap(), A = /* @__PURE__ */ new WeakMap(), at = /* @__PURE__ */ new WeakMap(), ot = /* @__PURE__ */ new WeakMap(), st = /* @__PURE__ */ new WeakSet(), ct = function(e) {
	let n = t(this, A).byteLength;
	for (; n < e;) n *= 2;
	if (n === t(this, A).byteLength) return;
	let i = new ArrayBuffer(n), a = new Uint8Array(i);
	a.set(t(this, at), 0), r(this, A, i), r(this, at, a);
};
var ut = 2 ** 24, dt = 2, ft, j, pt, M, N, mt, ht, gt, _t, vt, yt, bt, xt, St = class extends rt {
	constructor(e) {
		super(), n(this, mt), n(this, gt), n(this, vt), n(this, bt), n(this, ft, void 0), n(this, j, []), n(this, pt, void 0), n(this, M, void 0), n(this, N, []), r(this, ft, e), r(this, pt, e.options?.chunked ?? !1), r(this, M, e.options?.chunkSize ?? ut);
	}
	write(e) {
		t(this, j).push({
			data: e.slice(),
			start: this.pos
		}), this.pos += e.byteLength;
	}
	flush() {
		if (t(this, j).length === 0) return;
		let e = [], n = [...t(this, j)].sort((e, t) => e.start - t.start);
		e.push({
			start: n[0].start,
			size: n[0].data.byteLength
		});
		for (let t = 1; t < n.length; t++) {
			let r = e[e.length - 1], i = n[t];
			i.start <= r.start + r.size ? r.size = Math.max(r.size, i.start + i.data.byteLength - r.start) : e.push({
				start: i.start,
				size: i.data.byteLength
			});
		}
		for (let n of e) {
			n.data = new Uint8Array(n.size);
			for (let e of t(this, j)) n.start <= e.start && e.start < n.start + n.size && n.data.set(e.data, e.start - n.start);
			t(this, pt) ? (a(this, mt, ht).call(this, n.data, n.start), a(this, bt, xt).call(this)) : t(this, ft).options.onData?.(n.data, n.start);
		}
		t(this, j).length = 0;
	}
	finalize() {
		t(this, pt) && a(this, bt, xt).call(this, !0);
	}
};
ft = /* @__PURE__ */ new WeakMap(), j = /* @__PURE__ */ new WeakMap(), pt = /* @__PURE__ */ new WeakMap(), M = /* @__PURE__ */ new WeakMap(), N = /* @__PURE__ */ new WeakMap(), mt = /* @__PURE__ */ new WeakSet(), ht = function(e, n) {
	let r = t(this, N).findIndex((e) => e.start <= n && n < e.start + t(this, M));
	r === -1 && (r = a(this, vt, yt).call(this, n));
	let i = t(this, N)[r], o = n - i.start, s = e.subarray(0, Math.min(t(this, M) - o, e.byteLength));
	i.data.set(s, o);
	let c = {
		start: o,
		end: o + s.byteLength
	};
	if (a(this, gt, _t).call(this, i, c), i.written[0].start === 0 && i.written[0].end === t(this, M) && (i.shouldFlush = !0), t(this, N).length > dt) {
		for (let e = 0; e < t(this, N).length - 1; e++) t(this, N)[e].shouldFlush = !0;
		a(this, bt, xt).call(this);
	}
	s.byteLength < e.byteLength && a(this, mt, ht).call(this, e.subarray(s.byteLength), n + s.byteLength);
}, gt = /* @__PURE__ */ new WeakSet(), _t = function(e, t) {
	let n = 0, r = e.written.length - 1, i = -1;
	for (; n <= r;) {
		let a = Math.floor(n + (r - n + 1) / 2);
		e.written[a].start <= t.start ? (n = a + 1, i = a) : r = a - 1;
	}
	for (e.written.splice(i + 1, 0, t), (i === -1 || e.written[i].end < t.start) && i++; i < e.written.length - 1 && e.written[i].end >= e.written[i + 1].start;) e.written[i].end = Math.max(e.written[i].end, e.written[i + 1].end), e.written.splice(i + 1, 1);
}, vt = /* @__PURE__ */ new WeakSet(), yt = function(e) {
	let n = {
		start: Math.floor(e / t(this, M)) * t(this, M),
		data: new Uint8Array(t(this, M)),
		written: [],
		shouldFlush: !1
	};
	return t(this, N).push(n), t(this, N).sort((e, t) => e.start - t.start), t(this, N).indexOf(n);
}, bt = /* @__PURE__ */ new WeakSet(), xt = function(e = !1) {
	for (let n = 0; n < t(this, N).length; n++) {
		let r = t(this, N)[n];
		if (r.shouldFlush || e) {
			for (let e of r.written) t(this, ft).options.onData?.(r.data.subarray(e.start, e.end), r.start + e.start);
			t(this, N).splice(n--, 1);
		}
	}
};
var Ct = class extends St {
	constructor(e) {
		super(new tt({
			onData: (t, n) => e.stream.write({
				type: "write",
				data: t,
				position: n
			}),
			chunked: !0,
			chunkSize: e.options?.chunkSize
		}));
	}
}, wt = 1e3, Tt = [
	"avc",
	"hevc",
	"vp9",
	"av1"
], Et = ["aac", "opus"], Dt = 2082844800, Ot = [
	"strict",
	"offset",
	"cross-track-offset"
], P, F, kt, I, L, R, z, B, At, V, H, jt, Mt, Nt, Pt, Ft, It, Lt, Rt, zt, Bt, Vt, Ht, Ut, U, W, Wt, Gt, Kt, qt, Jt, Yt, G, Xt, Zt, Qt, $t = class {
	constructor(e) {
		if (n(this, Mt), n(this, Pt), n(this, It), n(this, Rt), n(this, Bt), n(this, Ht), n(this, U), n(this, Wt), n(this, Kt), n(this, Jt), n(this, G), n(this, Zt), n(this, P, void 0), n(this, F, void 0), n(this, kt, void 0), n(this, I, void 0), n(this, L, null), n(this, R, null), n(this, z, Math.floor(Date.now() / 1e3) + Dt), n(this, B, []), n(this, At, 1), n(this, V, []), n(this, H, []), n(this, jt, !1), a(this, Mt, Nt).call(this, e), e.video = w(e.video), e.audio = w(e.audio), e.fastStart = w(e.fastStart), this.target = e.target, r(this, P, {
			firstTimestampBehavior: "strict",
			...e
		}), e.target instanceof et) r(this, F, new lt(e.target));
		else if (e.target instanceof tt) r(this, F, new St(e.target));
		else if (e.target instanceof nt) r(this, F, new Ct(e.target));
		else throw Error(`Invalid target: ${e.target}`);
		a(this, Rt, zt).call(this), a(this, Pt, Ft).call(this);
	}
	addVideoChunk(e, t, n, r) {
		if (!(e instanceof EncodedVideoChunk)) throw TypeError("addVideoChunk's first argument (sample) must be of type EncodedVideoChunk.");
		if (t && typeof t != "object") throw TypeError("addVideoChunk's second argument (meta), when provided, must be an object.");
		if (n !== void 0 && (!Number.isFinite(n) || n < 0)) throw TypeError("addVideoChunk's third argument (timestamp), when provided, must be a non-negative real number.");
		if (r !== void 0 && !Number.isFinite(r)) throw TypeError("addVideoChunk's fourth argument (compositionTimeOffset), when provided, must be a real number.");
		let i = new Uint8Array(e.byteLength);
		e.copyTo(i), this.addVideoChunkRaw(i, e.type, n ?? e.timestamp, e.duration, t, r);
	}
	addVideoChunkRaw(e, n, r, i, o, s) {
		if (!(e instanceof Uint8Array)) throw TypeError("addVideoChunkRaw's first argument (data) must be an instance of Uint8Array.");
		if (n !== "key" && n !== "delta") throw TypeError("addVideoChunkRaw's second argument (type) must be either 'key' or 'delta'.");
		if (!Number.isFinite(r) || r < 0) throw TypeError("addVideoChunkRaw's third argument (timestamp) must be a non-negative real number.");
		if (!Number.isFinite(i) || i < 0) throw TypeError("addVideoChunkRaw's fourth argument (duration) must be a non-negative real number.");
		if (o && typeof o != "object") throw TypeError("addVideoChunkRaw's fifth argument (meta), when provided, must be an object.");
		if (s !== void 0 && !Number.isFinite(s)) throw TypeError("addVideoChunkRaw's sixth argument (compositionTimeOffset), when provided, must be a real number.");
		if (a(this, Zt, Qt).call(this), !t(this, P).video) throw Error("No video track declared.");
		if (typeof t(this, P).fastStart == "object" && t(this, L).samples.length === t(this, P).fastStart.expectedVideoChunks) throw Error(`Cannot add more video chunks than specified in 'fastStart' (${t(this, P).fastStart.expectedVideoChunks}).`);
		let c = a(this, Ht, Ut).call(this, t(this, L), e, n, r, i, o, s);
		if (t(this, P).fastStart === "fragmented" && t(this, R)) {
			for (; t(this, H).length > 0 && t(this, H)[0].decodeTimestamp <= c.decodeTimestamp;) {
				let e = t(this, H).shift();
				a(this, U, W).call(this, t(this, R), e);
			}
			c.decodeTimestamp <= t(this, R).lastDecodeTimestamp ? a(this, U, W).call(this, t(this, L), c) : t(this, V).push(c);
		} else a(this, U, W).call(this, t(this, L), c);
	}
	addAudioChunk(e, t, n) {
		if (!(e instanceof EncodedAudioChunk)) throw TypeError("addAudioChunk's first argument (sample) must be of type EncodedAudioChunk.");
		if (t && typeof t != "object") throw TypeError("addAudioChunk's second argument (meta), when provided, must be an object.");
		if (n !== void 0 && (!Number.isFinite(n) || n < 0)) throw TypeError("addAudioChunk's third argument (timestamp), when provided, must be a non-negative real number.");
		let r = new Uint8Array(e.byteLength);
		e.copyTo(r), this.addAudioChunkRaw(r, e.type, n ?? e.timestamp, e.duration, t);
	}
	addAudioChunkRaw(e, n, r, i, o) {
		if (!(e instanceof Uint8Array)) throw TypeError("addAudioChunkRaw's first argument (data) must be an instance of Uint8Array.");
		if (n !== "key" && n !== "delta") throw TypeError("addAudioChunkRaw's second argument (type) must be either 'key' or 'delta'.");
		if (!Number.isFinite(r) || r < 0) throw TypeError("addAudioChunkRaw's third argument (timestamp) must be a non-negative real number.");
		if (!Number.isFinite(i) || i < 0) throw TypeError("addAudioChunkRaw's fourth argument (duration) must be a non-negative real number.");
		if (o && typeof o != "object") throw TypeError("addAudioChunkRaw's fifth argument (meta), when provided, must be an object.");
		if (a(this, Zt, Qt).call(this), !t(this, P).audio) throw Error("No audio track declared.");
		if (typeof t(this, P).fastStart == "object" && t(this, R).samples.length === t(this, P).fastStart.expectedAudioChunks) throw Error(`Cannot add more audio chunks than specified in 'fastStart' (${t(this, P).fastStart.expectedAudioChunks}).`);
		let s = a(this, Ht, Ut).call(this, t(this, R), e, n, r, i, o);
		if (t(this, P).fastStart === "fragmented" && t(this, L)) {
			for (; t(this, V).length > 0 && t(this, V)[0].decodeTimestamp <= s.decodeTimestamp;) {
				let e = t(this, V).shift();
				a(this, U, W).call(this, t(this, L), e);
			}
			s.decodeTimestamp <= t(this, L).lastDecodeTimestamp ? a(this, U, W).call(this, t(this, R), s) : t(this, H).push(s);
		} else a(this, U, W).call(this, t(this, R), s);
	}
	finalize() {
		if (t(this, jt)) throw Error("Cannot finalize a muxer more than once.");
		if (t(this, P).fastStart === "fragmented") {
			for (let e of t(this, V)) a(this, U, W).call(this, t(this, L), e);
			for (let e of t(this, H)) a(this, U, W).call(this, t(this, R), e);
			a(this, Jt, Yt).call(this, !1);
		} else t(this, L) && a(this, Kt, qt).call(this, t(this, L)), t(this, R) && a(this, Kt, qt).call(this, t(this, R));
		let e = [t(this, L), t(this, R)].filter(Boolean);
		if (t(this, P).fastStart === "in-memory") {
			let n;
			for (let r = 0; r < 2; r++) {
				let r = ie(e, t(this, z)), i = t(this, F).measureBox(r);
				n = t(this, F).measureBox(t(this, I));
				let a = t(this, F).pos + i + n;
				for (let e of t(this, B)) {
					e.offset = a;
					for (let { data: t } of e.samples) a += t.byteLength, n += t.byteLength;
				}
				if (a < 2 ** 32) break;
				n >= 2 ** 32 && (t(this, I).largeSize = !0);
			}
			let r = ie(e, t(this, z));
			t(this, F).writeBox(r), t(this, I).size = n, t(this, F).writeBox(t(this, I));
			for (let e of t(this, B)) for (let n of e.samples) t(this, F).write(n.data), n.data = null;
		} else if (t(this, P).fastStart === "fragmented") {
			let n = t(this, F).pos, r = Ke(e);
			t(this, F).writeBox(r);
			let i = t(this, F).pos - n;
			t(this, F).seek(t(this, F).pos - 4), t(this, F).writeU32(i);
		} else {
			let n = t(this, F).offsets.get(t(this, I)), r = t(this, F).pos - n;
			t(this, I).size = r, t(this, I).largeSize = r >= 2 ** 32, t(this, F).patchBox(t(this, I));
			let i = ie(e, t(this, z));
			if (typeof t(this, P).fastStart == "object") {
				t(this, F).seek(t(this, kt)), t(this, F).writeBox(i);
				let e = n - t(this, F).pos;
				t(this, F).writeBox(re(e));
			} else t(this, F).writeBox(i);
		}
		a(this, G, Xt).call(this), t(this, F).finalize(), r(this, jt, !0);
	}
};
P = /* @__PURE__ */ new WeakMap(), F = /* @__PURE__ */ new WeakMap(), kt = /* @__PURE__ */ new WeakMap(), I = /* @__PURE__ */ new WeakMap(), L = /* @__PURE__ */ new WeakMap(), R = /* @__PURE__ */ new WeakMap(), z = /* @__PURE__ */ new WeakMap(), B = /* @__PURE__ */ new WeakMap(), At = /* @__PURE__ */ new WeakMap(), V = /* @__PURE__ */ new WeakMap(), H = /* @__PURE__ */ new WeakMap(), jt = /* @__PURE__ */ new WeakMap(), Mt = /* @__PURE__ */ new WeakSet(), Nt = function(e) {
	if (typeof e != "object") throw TypeError("The muxer requires an options object to be passed to its constructor.");
	if (!(e.target instanceof $e)) throw TypeError("The target must be provided and an instance of Target.");
	if (e.video) {
		if (!Tt.includes(e.video.codec)) throw TypeError(`Unsupported video codec: ${e.video.codec}`);
		if (!Number.isInteger(e.video.width) || e.video.width <= 0) throw TypeError(`Invalid video width: ${e.video.width}. Must be a positive integer.`);
		if (!Number.isInteger(e.video.height) || e.video.height <= 0) throw TypeError(`Invalid video height: ${e.video.height}. Must be a positive integer.`);
		let t = e.video.rotation;
		if (typeof t == "number" && ![
			0,
			90,
			180,
			270
		].includes(t)) throw TypeError(`Invalid video rotation: ${t}. Has to be 0, 90, 180 or 270.`);
		if (Array.isArray(t) && (t.length !== 9 || t.some((e) => typeof e != "number"))) throw TypeError(`Invalid video transformation matrix: ${t.join()}`);
		if (e.video.frameRate !== void 0 && (!Number.isInteger(e.video.frameRate) || e.video.frameRate <= 0)) throw TypeError(`Invalid video frame rate: ${e.video.frameRate}. Must be a positive integer.`);
	}
	if (e.audio) {
		if (!Et.includes(e.audio.codec)) throw TypeError(`Unsupported audio codec: ${e.audio.codec}`);
		if (!Number.isInteger(e.audio.numberOfChannels) || e.audio.numberOfChannels <= 0) throw TypeError(`Invalid number of audio channels: ${e.audio.numberOfChannels}. Must be a positive integer.`);
		if (!Number.isInteger(e.audio.sampleRate) || e.audio.sampleRate <= 0) throw TypeError(`Invalid audio sample rate: ${e.audio.sampleRate}. Must be a positive integer.`);
	}
	if (e.firstTimestampBehavior && !Ot.includes(e.firstTimestampBehavior)) throw TypeError(`Invalid first timestamp behavior: ${e.firstTimestampBehavior}`);
	if (typeof e.fastStart == "object") {
		if (e.video) {
			if (e.fastStart.expectedVideoChunks === void 0) throw TypeError("'fastStart' is an object but is missing property 'expectedVideoChunks'.");
			if (!Number.isInteger(e.fastStart.expectedVideoChunks) || e.fastStart.expectedVideoChunks < 0) throw TypeError("'expectedVideoChunks' must be a non-negative integer.");
		}
		if (e.audio) {
			if (e.fastStart.expectedAudioChunks === void 0) throw TypeError("'fastStart' is an object but is missing property 'expectedAudioChunks'.");
			if (!Number.isInteger(e.fastStart.expectedAudioChunks) || e.fastStart.expectedAudioChunks < 0) throw TypeError("'expectedAudioChunks' must be a non-negative integer.");
		}
	} else if (![
		!1,
		"in-memory",
		"fragmented"
	].includes(e.fastStart)) throw TypeError("'fastStart' option must be false, 'in-memory', 'fragmented' or an object.");
	if (e.minFragmentDuration !== void 0 && (!Number.isFinite(e.minFragmentDuration) || e.minFragmentDuration < 0)) throw TypeError("'minFragmentDuration' must be a non-negative number.");
}, Pt = /* @__PURE__ */ new WeakSet(), Ft = function() {
	if (t(this, F).writeBox(te({
		holdsAvc: t(this, P).video?.codec === "avc",
		fragmented: t(this, P).fastStart === "fragmented"
	})), r(this, kt, t(this, F).pos), t(this, P).fastStart === "in-memory") r(this, I, ne(!1));
	else if (t(this, P).fastStart !== "fragmented") {
		if (typeof t(this, P).fastStart == "object") {
			let e = a(this, It, Lt).call(this);
			t(this, F).seek(t(this, F).pos + e);
		}
		r(this, I, ne(!0)), t(this, F).writeBox(t(this, I));
	}
	a(this, G, Xt).call(this);
}, It = /* @__PURE__ */ new WeakSet(), Lt = function() {
	if (typeof t(this, P).fastStart != "object") return;
	let e = 0, n = [t(this, P).fastStart.expectedVideoChunks, t(this, P).fastStart.expectedAudioChunks];
	for (let t of n) t && (e += 8 * Math.ceil(2 / 3 * t), e += 4 * t, e += 12 * Math.ceil(2 / 3 * t), e += 4 * t, e += 8 * t);
	return e += 4096, e;
}, Rt = /* @__PURE__ */ new WeakSet(), zt = function() {
	if (t(this, P).video && r(this, L, {
		id: 1,
		info: {
			type: "video",
			codec: t(this, P).video.codec,
			width: t(this, P).video.width,
			height: t(this, P).video.height,
			rotation: t(this, P).video.rotation ?? 0,
			decoderConfig: null
		},
		timescale: t(this, P).video.frameRate ?? 57600,
		samples: [],
		finalizedChunks: [],
		currentChunk: null,
		firstDecodeTimestamp: void 0,
		lastDecodeTimestamp: -1,
		timeToSampleTable: [],
		compositionTimeOffsetTable: [],
		lastTimescaleUnits: null,
		lastSample: null,
		compactlyCodedChunkTable: []
	}), t(this, P).audio && (r(this, R, {
		id: t(this, P).video ? 2 : 1,
		info: {
			type: "audio",
			codec: t(this, P).audio.codec,
			numberOfChannels: t(this, P).audio.numberOfChannels,
			sampleRate: t(this, P).audio.sampleRate,
			decoderConfig: null
		},
		timescale: t(this, P).audio.sampleRate,
		samples: [],
		finalizedChunks: [],
		currentChunk: null,
		firstDecodeTimestamp: void 0,
		lastDecodeTimestamp: -1,
		timeToSampleTable: [],
		compositionTimeOffsetTable: [],
		lastTimescaleUnits: null,
		lastSample: null,
		compactlyCodedChunkTable: []
	}), t(this, P).audio.codec === "aac")) {
		let e = a(this, Bt, Vt).call(this, 2, t(this, P).audio.sampleRate, t(this, P).audio.numberOfChannels);
		t(this, R).info.decoderConfig = {
			codec: t(this, P).audio.codec,
			description: e,
			numberOfChannels: t(this, P).audio.numberOfChannels,
			sampleRate: t(this, P).audio.sampleRate
		};
	}
}, Bt = /* @__PURE__ */ new WeakSet(), Vt = function(e, t, n) {
	let r = [
		96e3,
		88200,
		64e3,
		48e3,
		44100,
		32e3,
		24e3,
		22050,
		16e3,
		12e3,
		11025,
		8e3,
		7350
	].indexOf(t), i = n, a = "";
	a += e.toString(2).padStart(5, "0"), a += r.toString(2).padStart(4, "0"), r === 15 && (a += t.toString(2).padStart(24, "0")), a += i.toString(2).padStart(4, "0");
	let o = Math.ceil(a.length / 8) * 8;
	a = a.padEnd(o, "0");
	let s = new Uint8Array(a.length / 8);
	for (let e = 0; e < a.length; e += 8) s[e / 8] = parseInt(a.slice(e, e + 8), 2);
	return s;
}, Ht = /* @__PURE__ */ new WeakSet(), Ut = function(e, t, n, r, i, o, s) {
	let c = r / 1e6, l = (r - (s ?? 0)) / 1e6, u = i / 1e6, d = a(this, Wt, Gt).call(this, c, l, e);
	return c = d.presentationTimestamp, l = d.decodeTimestamp, o?.decoderConfig && (e.info.decoderConfig === null ? e.info.decoderConfig = o.decoderConfig : Object.assign(e.info.decoderConfig, o.decoderConfig)), {
		presentationTimestamp: c,
		decodeTimestamp: l,
		duration: u,
		data: t,
		size: t.byteLength,
		type: n,
		timescaleUnitsToNextSample: x(u, e.timescale)
	};
}, U = /* @__PURE__ */ new WeakSet(), W = function(e, n) {
	t(this, P).fastStart !== "fragmented" && e.samples.push(n);
	let r = x(n.presentationTimestamp - n.decodeTimestamp, e.timescale);
	if (e.lastTimescaleUnits !== null) {
		let i = x(n.decodeTimestamp, e.timescale, !1), a = Math.round(i - e.lastTimescaleUnits);
		if (e.lastTimescaleUnits += a, e.lastSample.timescaleUnitsToNextSample = a, t(this, P).fastStart !== "fragmented") {
			let t = y(e.timeToSampleTable);
			t.sampleCount === 1 ? (t.sampleDelta = a, t.sampleCount++) : t.sampleDelta === a ? t.sampleCount++ : (t.sampleCount--, e.timeToSampleTable.push({
				sampleCount: 2,
				sampleDelta: a
			}));
			let n = y(e.compositionTimeOffsetTable);
			n.sampleCompositionTimeOffset === r ? n.sampleCount++ : e.compositionTimeOffsetTable.push({
				sampleCount: 1,
				sampleCompositionTimeOffset: r
			});
		}
	} else e.lastTimescaleUnits = 0, t(this, P).fastStart !== "fragmented" && (e.timeToSampleTable.push({
		sampleCount: 1,
		sampleDelta: x(n.duration, e.timescale)
	}), e.compositionTimeOffsetTable.push({
		sampleCount: 1,
		sampleCompositionTimeOffset: r
	}));
	e.lastSample = n;
	let i = !1;
	if (!e.currentChunk) i = !0;
	else {
		let r = n.presentationTimestamp - e.currentChunk.startTimestamp;
		if (t(this, P).fastStart === "fragmented") {
			let o = t(this, L) ?? t(this, R), s = t(this, P).minFragmentDuration ?? 1;
			e === o && n.type === "key" && r >= s && (i = !0, a(this, Jt, Yt).call(this));
		} else i = r >= .5;
	}
	i && (e.currentChunk && a(this, Kt, qt).call(this, e), e.currentChunk = {
		startTimestamp: n.presentationTimestamp,
		samples: []
	}), e.currentChunk.samples.push(n);
}, Wt = /* @__PURE__ */ new WeakSet(), Gt = function(e, n, r) {
	let i = t(this, P).firstTimestampBehavior === "strict", a = r.lastDecodeTimestamp === -1;
	if (i && a && n !== 0) throw Error(`The first chunk for your media track must have a timestamp of 0 (received DTS=${n}).Non-zero first timestamps are often caused by directly piping frames or audio data from a MediaStreamTrack into the encoder. Their timestamps are typically relative to the age of thedocument, which is probably what you want.

If you want to offset all timestamps of a track such that the first one is zero, set firstTimestampBehavior: 'offset' in the options.
`);
	if (t(this, P).firstTimestampBehavior === "offset" || t(this, P).firstTimestampBehavior === "cross-track-offset") {
		r.firstDecodeTimestamp === void 0 && (r.firstDecodeTimestamp = n);
		let i;
		i = t(this, P).firstTimestampBehavior === "offset" ? r.firstDecodeTimestamp : Math.min(t(this, L)?.firstDecodeTimestamp ?? Infinity, t(this, R)?.firstDecodeTimestamp ?? Infinity), n -= i, e -= i;
	}
	if (n < r.lastDecodeTimestamp) throw Error(`Timestamps must be monotonically increasing (DTS went from ${r.lastDecodeTimestamp * 1e6} to ${n * 1e6}).`);
	return r.lastDecodeTimestamp = n, {
		presentationTimestamp: e,
		decodeTimestamp: n
	};
}, Kt = /* @__PURE__ */ new WeakSet(), qt = function(e) {
	if (t(this, P).fastStart === "fragmented") throw Error("Can't finalize individual chunks if 'fastStart' is set to 'fragmented'.");
	if (e.currentChunk) {
		if (e.finalizedChunks.push(e.currentChunk), t(this, B).push(e.currentChunk), (e.compactlyCodedChunkTable.length === 0 || y(e.compactlyCodedChunkTable).samplesPerChunk !== e.currentChunk.samples.length) && e.compactlyCodedChunkTable.push({
			firstChunk: e.finalizedChunks.length,
			samplesPerChunk: e.currentChunk.samples.length
		}), t(this, P).fastStart === "in-memory") e.currentChunk.offset = 0;
		else {
			e.currentChunk.offset = t(this, F).pos;
			for (let n of e.currentChunk.samples) t(this, F).write(n.data), n.data = null;
			a(this, G, Xt).call(this);
		}
	}
}, Jt = /* @__PURE__ */ new WeakSet(), Yt = function(e = !0) {
	if (t(this, P).fastStart !== "fragmented") throw Error("Can't finalize a fragment unless 'fastStart' is set to 'fragmented'.");
	let n = [t(this, L), t(this, R)].filter((e) => e && e.currentChunk);
	if (n.length === 0) return;
	let r = i(this, At)._++;
	if (r === 1) {
		let e = ie(n, t(this, z), !0);
		t(this, F).writeBox(e);
	}
	let o = t(this, F).pos, s = ze(r, n);
	t(this, F).writeBox(s);
	{
		let e = ne(!1), r = 0;
		for (let e of n) for (let t of e.currentChunk.samples) r += t.size;
		let i = t(this, F).measureBox(e) + r;
		i >= 2 ** 32 && (e.largeSize = !0, i = t(this, F).measureBox(e) + r), e.size = i, t(this, F).writeBox(e);
	}
	for (let e of n) {
		e.currentChunk.offset = t(this, F).pos, e.currentChunk.moofOffset = o;
		for (let n of e.currentChunk.samples) t(this, F).write(n.data), n.data = null;
	}
	let c = t(this, F).pos;
	t(this, F).seek(t(this, F).offsets.get(s));
	let l = ze(r, n);
	t(this, F).writeBox(l), t(this, F).seek(c);
	for (let e of n) e.finalizedChunks.push(e.currentChunk), t(this, B).push(e.currentChunk), e.currentChunk = null;
	e && a(this, G, Xt).call(this);
}, G = /* @__PURE__ */ new WeakSet(), Xt = function() {
	t(this, F) instanceof St && t(this, F).flush();
}, Zt = /* @__PURE__ */ new WeakSet(), Qt = function() {
	if (t(this, jt)) throw Error("Cannot add new video or audio chunks after the file has been finalized.");
};
// src/lib/studio/subtitles.ts
function en(e) {
	return String(e ?? "").replace(/\s+/g, " ").trim();
}
function tn(e, t = 1) {
	let n = en(e).replace(/\s/g, "").length;
	return Math.max(t, n);
}
function nn(e, t) {
	if (!e.length) return [];
	let n = e.map((e) => tn(e, 8)), r = n.reduce((e, t) => e + t, 0), i = [], a = 0;
	for (let e = 0; e < n.length; e++) {
		let o = a / r * t;
		a += n[e];
		let s = e === n.length - 1 ? t : a / r * t;
		i.push({
			start: o,
			end: s
		});
	}
	return i;
}
var rn = /* @__PURE__ */ new Set(/* @__PURE__ */ "mr.mrs.ms.dr.prof.sr.jr.st.mt.vs.approx.dept.est.fig.inc.ltd.corp.jan.feb.mar.apr.jun.jul.aug.sep.sept.oct.nov.dec".split(".")), an = /^(?:\p{L}\.){2,}$/u, on = (e) => an.test(e) && e.toLowerCase() !== "v.v." || rn.has(e.replace(/^["'“‘(\[«]+/u, "").slice(0, -1).toLowerCase());
function sn(e) {
	let t = en(e).split(" ").filter(Boolean), n = [], r = [];
	for (let e of t) {
		r.push(e);
		let t = e.replace(/["'”’)\]»]+$/u, "");
		t === e && t.endsWith(".") && on(t) || (/[.!?…]$/u.test(t) ? (n.push({
			words: r,
			sentenceEnd: !0
		}), r = []) : /[,;:]$/u.test(t) && (n.push({
			words: r,
			sentenceEnd: !1
		}), r = []));
	}
	return r.length && n.push({
		words: r,
		sentenceEnd: !0
	}), n;
}
function cn(e, t) {
	let n = Math.ceil(e.length / t), r = [], i = 0;
	for (let t = 0; t < n; t++) {
		let a = Math.ceil((e.length - i) / (n - t));
		r.push(e.slice(i, i + a)), i += a;
	}
	return r;
}
var ln = (e) => e.join(" ").length, un = (e, t, n) => e.length === 1 || e.length <= t && ln(e) <= n;
function dn(e, t, n, r) {
	let i = [], a = -1;
	for (let t of e) i.push(a += t.length + 1);
	let o = i[i.length - 1], s = [], c = 0;
	for (let n = 1; n < t; n++) {
		let r = o * n / t, a = c;
		for (let o = c; o <= e.length - 1 - (t - n); o++) Math.abs(i[o] - r) < Math.abs(i[a] - r) && (a = o);
		s.push(e.slice(c, a + 1)), c = a + 1;
	}
	return s.push(e.slice(c)), s.every((e) => e.length && un(e, n, r)) ? s : null;
}
function fn(e, t, n) {
	let r = cn(e, t);
	if (r.every((e) => un(e, t, n))) return r;
	for (let i = r.length + 1; i < e.length; i++) {
		let r = dn(e, i, t, n);
		if (r) return r;
	}
	return e.map((e) => [e]);
}
function pn(e, t = 7, n = 44) {
	let r = Math.max(1, Math.floor(t)), i = Math.max(1, Math.floor(n)), a = [], o = [], s = () => {
		o.length && a.push(o.join(" ")), o = [];
	};
	for (let t of sn(e)) {
		if (un(t.words, r, i)) (o.length + t.words.length > r || o.length && ln([...o, ...t.words]) > i) && s(), o.push(...t.words);
		else {
			s();
			for (let e of fn(t.words, r, i)) a.push(e.join(" "));
		}
		t.sentenceEnd && s();
	}
	return s(), a;
}
function mn(e, t, n, r = 7) {
	let i = pn(e, r);
	if (!i.length || !(n > t)) return [];
	let a = i.map((e) => tn(e, 2)), o = a.reduce((e, t) => e + t, 0), s = n - t, c = [], l = 0;
	for (let e = 0; e < i.length; e++) {
		let r = t + l / o * s;
		l += a[e];
		let u = e === i.length - 1 ? n : t + l / o * s;
		c.push({
			start: r,
			end: u,
			text: i[e]
		});
	}
	return c;
}
function hn(e, t) {
	let n = 0, r = e.length - 1;
	for (; n <= r;) {
		let i = n + r >> 1, a = e[i];
		if (t < a.start) r = i - 1;
		else if (t >= a.end) n = i + 1;
		else return a;
	}
	return null;
}
function gn(e, t, n) {
	let r = [], i = "";
	for (let a of Array.from(e)) i && t(i + a) > n ? (r.push(i), i = a) : i += a;
	return i && r.push(i), r;
}
function _n(e, t, n, r = 2, i = !0) {
	let a = en(e);
	if (!a) return [];
	if (t(a) <= n) return [a];
	if (r < 2) return null;
	let o = a.split(" ");
	if (o.some((e) => t(e) > n)) {
		if (!i) return null;
		o = o.flatMap((e) => t(e) > n ? gn(e, t, n) : [e]);
	}
	let s = null, c = Infinity;
	for (let e = 1; e < o.length; e++) {
		let r = o.slice(0, e).join(" "), i = o.slice(e).join(" "), a = t(r), l = t(i);
		if (a <= n && l <= n) {
			let e = Math.max(a, l);
			e < c && (c = e, s = [r, i]);
		}
	}
	return s;
}
function vn(e, t, n, r, i) {
	for (let a of [!1, !0]) for (let o = r; o >= i; o -= 2) {
		let r = _n(e, t(o), n, 2, a);
		if (r) return {
			lines: r,
			size: o
		};
	}
	let a = t(i), o = en(e).split(" "), s = [], c = "";
	for (let e of o.flatMap((e) => a(e) > n ? gn(e, a, n) : [e])) {
		let t = c ? c + " " + e : e;
		c && a(t) > n ? (s.push(c), c = e) : c = t;
	}
	return c && s.push(c), s.length > 2 && (s[1] = s.slice(1).join(" ").slice(0, Math.max(1, s[1].length - 1)) + "…"), {
		lines: s.slice(0, 2),
		size: i
	};
}
// ../xk-ai/node_modules/@fontsource/be-vietnam-pro/files/be-vietnam-pro-latin-800-normal.woff2?url
var yn = "data:font/woff2;base64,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", bn = "data:font/woff2;base64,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", xn = "data:font/woff2;base64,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", Sn = "data:font/woff2;base64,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", Cn = "data:font/woff2;base64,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", wn = "data:font/woff2;base64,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", Tn = "Nội dung tạo bằng AI", En = "XKAI Be Vietnam Pro", K = `"${En}", "Be Vietnam Pro", "Segoe UI", Arial, sans-serif`, q = .3, Dn = 2, On = .08, J = 48e3, kn = 128e3, An = 600, jn = 60, Mn = 6e4, Nn = 209715200, Pn = {
	bg: "#050507",
	violet: "#4800A8",
	blue: "#1800F0",
	teal: "#189090",
	green: "#00D878",
	sun: "#EED65A"
}, Fn = "U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD", In = "U+0100-02BA,U+02BD-02C5,U+02C7-02CC,U+02CE-02D7,U+02DD-02FF,U+0304,U+0308,U+0329,U+1D00-1DBF,U+1E00-1E9F,U+1EF2-1EFF,U+2020,U+20A0-20AB,U+20AD-20C0,U+2113,U+2C60-2C7F,U+A720-A7FF", Ln = "U+0102-0103,U+0110-0111,U+0128-0129,U+0168-0169,U+01A0-01A1,U+01AF-01B0,U+0300-0301,U+0303-0304,U+0308-0309,U+0323,U+0329,U+1EA0-1EF9,U+20AB";
function Y() {
	try {
		return new DOMException("Đã hủy dựng video.", "AbortError");
	} catch {
		let e = /* @__PURE__ */ Error("Đã hủy dựng video.");
		return e.name = "AbortError", e;
	}
}
function X(e) {
	return !!e && typeof e == "object" && e.name === "AbortError";
}
function Z(e) {
	if (e?.aborted) throw Y();
}
var Rn = class extends Error {
	constructor(e) {
		super(e), this.name = "EncoderFailure";
	}
};
function zn(e) {
	let t = new AbortController();
	if (!e) return {
		ctrl: t,
		dispose: () => {}
	};
	let n = () => t.abort();
	return e.aborted ? t.abort() : e.addEventListener("abort", n, { once: !0 }), {
		ctrl: t,
		dispose: () => e.removeEventListener("abort", n)
	};
}
function Bn(e, t) {
	return t ? t.aborted ? Promise.reject(Y()) : new Promise((n, r) => {
		let i = () => r(Y());
		t.addEventListener("abort", i, { once: !0 }), e.then((e) => {
			t.removeEventListener("abort", i), n(e);
		}, (e) => {
			t.removeEventListener("abort", i), r(e);
		});
	}) : e;
}
function Vn() {
	return new Promise((e) => {
		if (typeof MessageChannel > "u") {
			setTimeout(e, 0);
			return;
		}
		let t = new MessageChannel();
		t.port1.onmessage = () => {
			t.port1.close(), e();
		}, t.port2.postMessage(0);
	});
}
function Hn(e, t, n, r, i, a = "Hết thời gian chờ.") {
	return new Promise((o, s) => {
		let c, l = () => {
			c && clearTimeout(c);
			for (let n of t) e.removeEventListener(n, u);
			for (let t of n) e.removeEventListener(t, d);
			i?.removeEventListener("abort", f);
		}, u = (e) => {
			l(), o(e);
		}, d = (e) => {
			l(), s(Object.assign(Error(a), { event: e }));
		}, f = () => {
			l(), s(Y());
		};
		for (let n of t) e.addEventListener(n, u);
		for (let t of n) e.addEventListener(t, d);
		if (i?.addEventListener("abort", f, { once: !0 }), i?.aborted) return f();
		r > 0 && (c = setTimeout(() => {
			l(), s(Error(a));
		}, r));
	});
}
function Q(e, t, n = !1) {
	if (!n && typeof OffscreenCanvas < "u") return new OffscreenCanvas(e, t);
	let r = document.createElement("canvas");
	return r.width = e, r.height = t, r;
}
function $(e, t = !0) {
	let n = !0;
	try {
		n = typeof localStorage > "u" || localStorage.getItem("xkai-gpu-canvas") !== "1";
	} catch {
		n = !0;
	}
	let r = e.getContext("2d", {
		alpha: t,
		...n ? { willReadFrequently: !0 } : {}
	});
	if (!r) throw Error("Trình duyệt không cấp được vùng vẽ (canvas). Hãy đóng bớt tab rồi thử lại.");
	return r;
}
function Un(e, t, n, r, i, a) {
	let o = Math.min(a, r / 2, i / 2);
	e.beginPath(), e.moveTo(t + o, n), e.arcTo(t + r, n, t + r, n + i, o), e.arcTo(t + r, n + i, t, n + i, o), e.arcTo(t, n + i, t, n, o), e.arcTo(t, n, t + r, n, o), e.closePath();
}
var Wn = null;
function Gn(e) {
	return typeof document > "u" || !document.fonts ? Promise.resolve() : (Wn ||= (async () => {
		if (typeof FontFace < "u") {
			let e = [
				[
					yn,
					Fn,
					"800"
				],
				[
					bn,
					In,
					"800"
				],
				[
					xn,
					Ln,
					"800"
				],
				[
					Sn,
					Fn,
					"600"
				],
				[
					Cn,
					In,
					"600"
				],
				[
					wn,
					Ln,
					"600"
				]
			].map(([e, t, n]) => new FontFace(En, `url(${JSON.stringify(e)}) format("woff2")`, {
				weight: n,
				unicodeRange: t,
				style: "normal"
			}));
			for (let t of e) document.fonts.add(t);
			await Promise.all(e.map((e) => e.load()));
		}
	})().catch((e) => {
		Wn = null, console.warn("[studio] Không nạp được chữ Be Vietnam Pro, dùng chữ dự phòng.", e);
	}), Wn.then(async () => {
		try {
			await Promise.all([document.fonts.load(`800 64px ${K}`, e || "Ấ"), document.fonts.load(`600 28px ${K}`, e || "Ấ")]);
		} catch {}
	}));
}
var Kn = /* @__PURE__ */ new Map(), qn = null;
function Jn() {
	return typeof window < "u" && (window.isSecureContext ?? !0) && typeof VideoEncoder == "function" && typeof VideoFrame == "function" && typeof AudioEncoder == "function" && typeof AudioData == "function";
}
function Yn() {
	return typeof window < "u" && typeof MediaRecorder == "function" && typeof HTMLCanvasElement < "u" && typeof HTMLCanvasElement.prototype.captureStream == "function" && typeof (window.AudioContext || window.webkitAudioContext) == "function";
}
function Xn(e) {
	try {
		return MediaRecorder.isTypeSupported(e);
	} catch {
		return !1;
	}
}
function Zn(e, t, n) {
	let r = Math.ceil(e / 16) * Math.ceil(t / 16), i = r * n;
	for (let [e, t, n] of [
		[
			8192,
			245760,
			"28"
		],
		[
			8704,
			522240,
			"2a"
		],
		[
			22080,
			589824,
			"32"
		],
		[
			36864,
			983040,
			"33"
		],
		[
			36864,
			2073600,
			"34"
		]
	]) if (r <= e && i <= t) return n;
	return "34";
}
function Qn(e, t, n) {
	return Math.round(Math.min(12e6, Math.max(15e5, e * t * n * .11)));
}
function $n(e, t, n, r, i = "no-preference") {
	return {
		codec: e,
		width: t,
		height: n,
		bitrate: Qn(t, n, r),
		framerate: r,
		avc: { format: "avc" },
		hardwareAcceleration: i
	};
}
function er(e) {
	return {
		codec: e,
		sampleRate: J,
		numberOfChannels: 2,
		bitrate: kn
	};
}
async function tr(e, t, n) {
	let r = Zn(e, t, n);
	for (let i of ["prefer-hardware", "no-preference"]) for (let a of [
		"avc1.6400",
		"avc1.4d00",
		"avc1.42e0"
	]) {
		let o = a + r;
		try {
			if ((await VideoEncoder.isConfigSupported($n(o, e, t, n, i))).supported) return {
				codec: o,
				hw: i
			};
		} catch {}
	}
	return null;
}
async function nr(e) {
	try {
		return !!(await AudioEncoder.isConfigSupported(er(e))).supported;
	} catch {
		return !1;
	}
}
var rr = [
	"video/mp4;codecs=\"avc1.640028,mp4a.40.2\"",
	"video/mp4;codecs=\"avc1.42E01E,mp4a.40.2\"",
	"video/mp4;codecs=avc1,mp4a.40.2",
	"video/mp4;codecs=avc1,mp4a"
], ir = [
	"video/mp4;codecs=avc1,opus",
	"video/mp4",
	"video/webm;codecs=vp9,opus",
	"video/webm;codecs=vp8,opus",
	"video/webm"
];
async function ar(e, t, n) {
	let r = Jn(), i = Yn(), a = r ? await tr(e, t, n) : null;
	if (a && await nr("mp4a.40.2")) return {
		kind: "webcodecs",
		videoCodec: a.codec,
		hw: a.hw,
		audioCodec: "aac",
		audioCodecString: "mp4a.40.2"
	};
	if (i) {
		for (let e of rr) if (Xn(e)) return {
			kind: "recorder",
			mimeType: e,
			container: "mp4"
		};
	}
	if (a && await nr("opus")) return {
		kind: "webcodecs",
		videoCodec: a.codec,
		hw: a.hw,
		audioCodec: "opus",
		audioCodecString: "opus"
	};
	if (i) {
		for (let e of ir) if (Xn(e)) return {
			kind: "recorder",
			mimeType: e,
			container: e.startsWith("video/mp4") ? "mp4" : "webm"
		};
	}
	return null;
}
function or(e, t, n) {
	let r = `${e}x${t}@${n}`, i = Kn.get(r);
	return i || (i = ar(e, t, n).then((e) => (qn = !!e && (e.kind === "webcodecs" || e.container === "mp4"), e)), Kn.set(r, i)), i;
}
function sr(e) {
	return /mp4a/i.test(e.mimeType) ? "aac" : e.container === "webm" || /opus/i.test(e.mimeType) ? "opus" : "aac";
}
function cr(e) {
	return e.kind === "webcodecs" ? {
		engine: "webcodecs",
		container: "mp4",
		video: e.videoCodec,
		audio: e.audioCodec === "aac" ? "AAC (mp4a.40.2)" : "Opus",
		realtime: !1,
		hardwareAcceleration: e.hw,
		audioCodec: e.audioCodec
	} : {
		engine: "mediarecorder",
		container: e.container,
		video: e.mimeType,
		audio: /mp4a/.test(e.mimeType) ? "AAC" : e.container === "webm" ? "Opus" : "theo trình duyệt",
		realtime: !0,
		hardwareAcceleration: "n/a",
		audioCodec: sr(e)
	};
}
async function lr(e = 1080, t = 1920, n = 30) {
	let r = await or(dr(e), dr(t), n);
	return r ? cr(r) : null;
}
function ur() {
	return qn === null ? typeof window > "u" ? !1 : Jn() ? !0 : Yn() && Xn("video/mp4") : qn;
}
typeof window < "u" && or(1080, 1920, 30).catch(() => {});
function dr(e) {
	return Math.max(2, Math.round(e / 2) * 2);
}
function fr() {
	let e = typeof OfflineAudioContext < "u" && OfflineAudioContext || window.webkitOfflineAudioContext;
	if (!e) throw Error("Trình duyệt không hỗ trợ xử lý âm thanh (Web Audio). Hãy dùng Chrome, Edge hoặc Safari bản mới.");
	return e;
}
async function pr(e, t) {
	if (!(e instanceof Blob) || e.size === 0) throw Error("Chưa có giọng đọc (tệp âm thanh trống).");
	let n = await Bn(e.arrayBuffer(), t), r = fr(), i = new r(2, 1, J), a;
	try {
		a = await Bn(new Promise((e, t) => {
			let r = i.decodeAudioData(n, e, t);
			r && typeof r.then == "function" && r.then(e, t);
		}), t);
	} catch (e) {
		throw X(e) ? e : Error("Không đọc được tệp giọng đọc. Hãy tạo lại giọng đọc rồi dựng lại.");
	}
	if (!(a.duration > .2)) throw Error("Giọng đọc quá ngắn hoặc trống, không dựng được video.");
	if (a.duration > An) throw Error("Giọng đọc dài quá 10 phút, bộ dựng trong trình duyệt không xử lý được.");
	if (a.numberOfChannels === 2 && a.sampleRate === J) return a;
	let o = new r(2, Math.ceil(a.duration * J), J), s = o.createBufferSource();
	return s.buffer = a, s.connect(o.destination), s.start(), Bn(o.startRendering(), t);
}
var mr = class extends Error {
	constructor() {
		super("Tệp quá lớn"), this.name = "TooBigError";
	}
};
async function hr(e, t, n = Nn) {
	if (e instanceof Blob) return e;
	if (typeof e != "string" || !e) throw Error("Thiếu nguồn hình.");
	let r = new AbortController(), i = () => r.abort();
	t?.addEventListener("abort", i, { once: !0 });
	let a = !1, o = setTimeout(() => {
		a = !0, r.abort();
	}, Mn);
	try {
		let t = await fetch(e, {
			mode: "cors",
			credentials: "omit",
			signal: r.signal
		});
		if (!t.ok) throw Error(`HTTP ${t.status}`);
		if (Number(t.headers.get("content-length") || 0) > n) throw r.abort(), new mr();
		let i = await t.blob();
		if (i.size > n) throw new mr();
		return i;
	} catch (e) {
		throw a && !t?.aborted && X(e) ? Error("Hết thời gian tải hình/clip.") : e;
	} finally {
		clearTimeout(o), t?.removeEventListener("abort", i);
	}
}
async function gr(e, t, n) {
	let r = await createImageBitmap(e), i = Math.max(t / r.width, n / r.height) * 1.04;
	if (i >= .95) return r;
	try {
		let e = await createImageBitmap(r, {
			resizeWidth: Math.max(1, Math.round(r.width * i)),
			resizeHeight: Math.max(1, Math.round(r.height * i)),
			resizeQuality: "high"
		});
		return r.close(), e;
	} catch {
		return r;
	}
}
async function _r(e, t, n, r, i) {
	let a = e?.media;
	if (!a || !a.src) return { kind: "none" };
	try {
		if (a.kind === "video") {
			let e = document.createElement("video");
			return e.crossOrigin = "anonymous", e.muted = !0, e.defaultMuted = !0, e.playsInline = !0, e.setAttribute("playsinline", ""), e.setAttribute("muted", ""), e.preload = "auto", e.loop = !0, {
				kind: "video",
				src: a.src,
				el: e,
				url: "",
				ready: !1,
				loading: null,
				duration: 0,
				failed: !1,
				presented: -1,
				rvfc: !1,
				waiters: [],
				playFails: 0,
				stopAt: null,
				blob: null,
				gen: 0,
				ctrl: null,
				missed: !1
			};
		}
		let e = await hr(a.src, r);
		return (await gr(e, Math.min(t, 64), Math.min(n, 64))).close(), {
			kind: "image",
			blob: e,
			bitmap: null,
			pending: null,
			failed: !1
		};
	} catch (e) {
		if (X(e)) throw e;
		return console.warn("[studio] Không tải được hình của cảnh, dùng nền thương hiệu + chữ.", e), { kind: "none" };
	}
}
function vr(e) {
	let t = $(Q(2, 2));
	t.drawImage(e, 0, 0, 2, 2), t.getImageData(0, 0, 1, 1);
}
async function yr(e, t, n) {
	let r = Array(e.length), i = 0, a = Array.from({ length: Math.min(t, e.length) }, async () => {
		for (; i < e.length;) {
			let t = i++;
			r[t] = await n(e[t], t);
		}
	});
	return await Promise.all(a), r;
}
function br(e, t) {
	let n = 0, r = e.length - 1;
	for (; n < r;) {
		let i = n + r + 1 >> 1;
		e[i].start <= t ? n = i : r = i - 1;
	}
	return n;
}
function xr(e, t) {
	let n = e[t].end - e[t].start, r = e[t + 1].end - e[t + 1].start;
	return Math.max(0, Math.min(q / 2, n / 2, r / 2));
}
function Sr(e, t) {
	let n = br(e, t);
	if (n > 0) {
		let r = xr(e, n - 1);
		if (r > 0 && t < e[n].start + r) {
			let i = (t - (e[n].start - r)) / (2 * r);
			return [[n - 1, 1], [n, Math.min(1, Math.max(0, i))]];
		}
	}
	if (n < e.length - 1) {
		let r = xr(e, n);
		if (r > 0 && t >= e[n].end - r) {
			let i = (t - (e[n].end - r)) / (2 * r);
			return [[n, 1], [n + 1, Math.min(1, Math.max(0, i))]];
		}
	}
	return [[n, 1]];
}
function Cr(e, t, n, r) {
	let i = Math.max(0, n - e.spans[t].start);
	return r.duration > .05 && (i %= r.duration, i = Math.min(i, Math.max(0, r.duration - .04))), i;
}
function wr(e, t, n, r, i, a, o, s, c) {
	let l = Math.max(i / n, a / r) * o, u = n * l, d = r * l, f = (u - i) / 2, p = (d - a) / 2, m = (i - u) / 2 + Math.max(-f, Math.min(f, s)), h = (a - d) / 2 + Math.max(-p, Math.min(p, c));
	e.drawImage(t, m, h, u, d);
}
function Tr(e, t, n) {
	let r = e.spans[t], i = r.start - q / 2, a = r.end + q / 2, o = Math.min(1, Math.max(0, (n - i) / Math.max(.001, a - i))), s = 1 + On * o, c = (s - 1) / 2 * .9, l = t % 4;
	return {
		z: s,
		dx: l === 0 ? -c * e.w * (o * 2 - 1) : l === 1 ? c * e.w * (o * 2 - 1) : 0,
		dy: l === 2 ? -c * e.h * (o * 2 - 1) : l === 3 ? c * e.h * (o * 2 - 1) : 0
	};
}
function Er(e, t) {
	let n = e.fallbackCache.get(t);
	if (n) return n;
	let r = Q(e.w, e.h), i = $(r, !1), a = i.createLinearGradient(0, 0, e.w, e.h), o = [
		Pn.violet,
		Pn.blue,
		Pn.teal,
		Pn.green
	], s = t % 4;
	a.addColorStop(0, o[s]), a.addColorStop(.55, o[(s + 1) % 4]), a.addColorStop(1, o[(s + 2) % 4]), i.fillStyle = a, i.fillRect(0, 0, e.w, e.h), i.fillStyle = "rgba(5,5,7,0.45)", i.fillRect(0, 0, e.w, e.h);
	let c = e.texts[t] || "";
	if (c) {
		let t = e.w * .8, n = Math.round(72 * e.s), r = (e) => (i.font = `800 ${e}px ${K}`, (e) => i.measureText(e).width), a = c.replace(/\s+/g, " ").trim().split(" "), o = n, s = [];
		for (; o >= 40 * e.s; o -= 4) {
			let e = r(o);
			s = [];
			let n = "";
			for (let r of a) {
				let i = n ? n + " " + r : r;
				n && e(i) > t ? (s.push(n), n = r) : n = i;
			}
			if (n && s.push(n), s.length <= 6) break;
		}
		s = s.slice(0, 6), i.font = `800 ${o}px ${K}`, i.textAlign = "center", i.textBaseline = "middle", i.fillStyle = "#F3F4F8";
		let l = o * 1.25, u = e.h * .36 - (s.length - 1) * l / 2;
		s.forEach((t, n) => i.fillText(t, e.w / 2, u + n * l));
	}
	return e.fallbackCache.set(t, r), r;
}
function Dr(e, t, n, r, i) {
	if (i <= 0) return;
	e.globalAlpha = i;
	let a = t.media[n];
	if (a.kind === "image" && a.bitmap) {
		let { z: i, dx: o, dy: s } = Tr(t, n, r);
		wr(e, a.bitmap, a.bitmap.width, a.bitmap.height, t.w, t.h, i, o, s);
	} else a.kind === "video" && a.ready && !a.failed && a.el.readyState >= 2 ? wr(e, a.el, a.el.videoWidth, a.el.videoHeight, t.w, t.h, 1, 0, 0) : e.drawImage(Er(t, n), 0, 0);
	e.globalAlpha = 1;
}
function Or(e, t, n, r) {
	if (!t && !n && !r) return null;
	let i = e.s, a = Math.round(e.h * .13), o = Q(e.w, Math.round(a + 140 * i)), s = $(o), c = s.createLinearGradient(0, 0, 0, o.height);
	c.addColorStop(0, "rgba(0,0,0,0.30)"), c.addColorStop(a / o.height, "rgba(0,0,0,0.26)"), c.addColorStop(1, "rgba(0,0,0,0)"), s.fillStyle = c, s.fillRect(0, 0, o.width, o.height);
	let l = 36 * i, u = a - 26 * i * 1.75 / 2;
	if (s.textBaseline = "middle", t) {
		let n = Math.round(26 * i);
		s.font = `600 ${n}px ${K}`;
		let r = Math.min(s.measureText(t).width, e.w * .5), a = 18 * i, o = n * 1.75, c = r + a * 2, d = e.w - l - c;
		s.fillStyle = "rgba(5,5,7,0.55)", Un(s, d, u, c, o, o / 2), s.fill(), s.strokeStyle = "rgba(255,255,255,0.28)", s.lineWidth = Math.max(1, 1.5 * i), s.stroke(), s.fillStyle = "#FFFFFF", s.textAlign = "left", s.fillText(t, d + a, u + o / 2, r);
	}
	if (n || r) {
		let t = 64 * i, o = l;
		if (r) {
			let e = r.width / r.height * t;
			s.drawImage(r, o, a - t / 2, e, t), o += e + 14 * i;
		}
		if (n) {
			let t = Math.round(32 * i);
			s.font = `800 ${t}px ${K}`, s.textAlign = "left", s.lineJoin = "round", s.lineWidth = t * .16, s.strokeStyle = "rgba(0,0,0,0.85)";
			let r = e.w * .45 - (o - l);
			s.strokeText(n, o, a, r), s.fillStyle = "#FFFFFF", s.fillText(n, o, a, r);
		}
	}
	return o;
}
function kr(e, t) {
	let n = e.s, r = e.w * .86, i = $(Q(4, 4)), { lines: a, size: o } = vn(t.text, (e) => (i.font = `800 ${e}px ${K}`, (e) => i.measureText(e).width), r, Math.round(64 * n), Math.round(44 * n)), s = o * 1.22, c = o * .6, l = Math.ceil(a.length * s + c * 2), u = Q(e.w, l), d = $(u);
	d.font = `800 ${o}px ${K}`, d.textAlign = "center", d.textBaseline = "middle", d.lineJoin = "round", d.miterLimit = 2;
	let f = e.w / 2, p = c + s / 2;
	return d.shadowColor = "rgba(0,0,0,0.6)", d.shadowBlur = o * .28, d.shadowOffsetY = o * .07, d.lineWidth = o * .2, d.strokeStyle = "#000000", a.forEach((e, t) => d.strokeText(e, f, p + t * s)), d.shadowColor = "transparent", d.shadowBlur = 0, d.shadowOffsetY = 0, d.fillStyle = "#FFFFFF", a.forEach((e, t) => d.fillText(e, f, p + t * s)), {
		canvas: u,
		y: Math.round(e.h * .7 - l / 2)
	};
}
function Ar(e, t, n) {
	e.globalAlpha = 1;
	for (let [r, i] of Sr(t.spans, n)) Dr(e, t, r, n, i);
	if (t.cues.length) {
		let r = hn(t.cues, n);
		if (r !== t.subCache.cue && (t.subCache.cue = r, t.subCache.canvas && (t.subCache.canvas.width = 0, t.subCache.canvas = null), r)) {
			let e = kr(t, r);
			t.subCache.canvas = e.canvas, t.subCache.y = e.y;
		}
		t.subCache.canvas && e.drawImage(t.subCache.canvas, 0, t.subCache.y);
	}
	t.overlay && e.drawImage(t.overlay, 0, 0);
}
function jr(e, t) {
	let n = e.media[t];
	return !n || n.kind !== "image" || n.bitmap || n.failed ? Promise.resolve() : (n.pending ||= gr(n.blob, e.w, e.h).then((e) => {
		n.bitmap = e;
	}).catch(() => {
		n.failed = !0;
	}).finally(() => {
		n.pending = null;
	}), n.pending);
}
function Mr(e, t) {
	if (e.ready || e.failed) return Promise.resolve();
	if (e.loading) return e.loading;
	let n = ++e.gen, r = zn(t);
	e.ctrl = r.ctrl;
	let i = r.ctrl.signal, a = () => i.aborted || e.gen !== n, o = (async () => {
		let t = e.blob ?? await hr(e.src, i);
		if (a()) throw Y();
		let n = URL.createObjectURL(t);
		if (a()) throw URL.revokeObjectURL(n), Y();
		e.url = n;
		let r = e.el;
		if (r.src = n, r.readyState < 2 && await Hn(r, ["loadeddata"], ["error"], Mn, i, "Không mở được clip."), a()) throw Y();
		if (!r.videoWidth || !r.videoHeight) throw Error("Clip không có hình.");
		vr(r), e.duration = Number.isFinite(r.duration) ? r.duration : 0, e.ready = !0;
	})().catch((r) => {
		let a = X(r) || i.aborted;
		if (e.gen === n && Nr(e, !1), a) {
			if (t?.aborted) throw Y();
		} else console.warn("[studio] Không tải được clip của cảnh, dùng nền thương hiệu + chữ.", r), e.failed = !0;
	}).finally(() => {
		r.dispose(), e.loading === o && (e.loading = null);
	});
	return e.loading = o, o;
}
function Nr(e, t = !0) {
	e.gen++, e.ctrl?.abort(), e.ctrl = null, e.loading = null, e.rvfc = !1, e.waiters = [], e.stopAt = null, e.presented = -1, e.ready = !1, t && (e.blob = null);
	try {
		e.el.pause(), e.el.getAttribute("src") && (e.el.removeAttribute("src"), e.el.load());
	} catch {}
	e.url && URL.revokeObjectURL(e.url), e.url = "";
}
function Pr(e, t, n) {
	let r = br(e.spans, t);
	e.media.forEach((i, a) => {
		i.kind === "video" && (t > e.spans[a].end + q ? (i.ready || i.url || i.loading || i.blob) && Nr(i) : a >= r && a <= r + 2 && !i.ready && !i.failed && !i.loading && Mr(i, n).catch(() => {}));
	});
}
var Fr = 209715200;
async function Ir(e, t, n) {
	let r = 0;
	await yr(e.media.filter((e) => e.kind === "video" && !e.failed && !e.blob), 3, async (e) => {
		if (!(r >= Fr)) try {
			let n = await hr(e.src, t, Fr - r);
			if (r + n.size > Fr) return;
			r += n.size, e.blob = n;
		} catch (n) {
			if (n instanceof mr) return;
			if (t.aborted) throw Y();
			console.warn("[studio] Không tải được clip của cảnh, dùng nền thương hiệu + chữ.", n), e.failed = !0;
		} finally {
			n?.();
		}
	});
}
function Lr(e, t) {
	e.media.forEach((n, r) => {
		let i = e.spans[r];
		(t > i.end + q || t < i.start - 4) && (n.kind === "image" && n.bitmap ? (n.bitmap.close(), n.bitmap = null) : n.kind === "video" && (t > i.end + q ? Nr(n) : n.el.paused || n.el.pause()));
	});
}
async function Rr(e, t, n) {
	if (e.failed || !e.ready || Math.abs(e.el.currentTime - t) < .001 && !e.el.seeking) return;
	e.el.paused || e.el.pause();
	let r = Hn(e.el, ["seeked"], ["error"], 8e3, n, "Clip không tua được.");
	e.el.currentTime = t;
	try {
		await r;
	} catch (t) {
		if (X(t)) throw t;
		e.failed = !0;
	}
}
function zr(e) {
	if (e.rvfc) return;
	let t = e.el;
	e.rvfc = !0;
	let n = (r, i) => {
		e.presented = i.mediaTime, e.stopAt !== null && i.mediaTime >= e.stopAt && (t.pause(), e.stopAt = null);
		let a = e.waiters;
		e.waiters = [];
		for (let e of a) e();
		e.rvfc && t.requestVideoFrameCallback(n);
	};
	t.requestVideoFrameCallback(n);
}
function Br(e, t) {
	return new Promise((n) => {
		let r = () => {
			clearTimeout(i), n(!0);
		}, i = setTimeout(() => {
			e.waiters = e.waiters.filter((e) => e !== r), n(!1);
		}, t);
		e.waiters.push(r);
	});
}
function Vr(e) {
	e.stopAt = null, e.el.paused || e.el.pause();
}
function Hr(e) {
	for (let t of e.media) t.kind === "video" && (Vr(t), t.presented = -1);
}
async function Ur(e, t, n, r) {
	if (e.failed || !e.ready) return;
	let i = e.el;
	if (!(e.playFails < 2 && typeof i.requestVideoFrameCallback == "function" && typeof document < "u" && document.visibilityState === "visible")) {
		Vr(e), await Rr(e, t, r), e.presented = -1;
		return;
	}
	zr(e);
	let a = .5 / n, o = async () => {
		Vr(e), await Rr(e, t, r), e.presented = e.el.currentTime;
	};
	if (e.presented < 0 || t < e.presented - .25 || t - e.presented > .6) {
		await o();
		return;
	}
	if (e.presented >= t - a) {
		Vr(e);
		return;
	}
	e.stopAt = t - a, i.playbackRate !== Dn && (i.playbackRate = Dn), i.paused && i.play().catch(() => {});
	let s = performance.now();
	for (; e.presented < t - a;) {
		if (Z(r), !await Br(e, 1500) || performance.now() - s > 3e3) {
			e.playFails++, await o();
			return;
		}
		if (t < e.presented - .25) {
			await o();
			return;
		}
	}
	Vr(e);
}
async function Wr(e, t, n, r) {
	let i = Sr(e.spans, t);
	for (let [a] of i) {
		let i = e.media[a];
		i.kind === "image" ? await jr(e, a) : i.kind === "video" && (await Mr(i, r), await Ur(i, Cr(e, a, t, i), n, r));
	}
	Pr(e, t, r), e.media.forEach((e, t) => {
		e.kind === "video" && !e.el.paused && !i.some(([e]) => e === t) && Vr(e);
	}), Gr(e, i[i.length - 1][0], t);
}
function Gr(e, t, n) {
	let r = t + 1;
	r < e.media.length && e.spans[r].start - n <= 3 && jr(e, r);
}
function Kr(e, t, n, r) {
	let i = t.getChannelData(0), a = t.numberOfChannels > 1 ? t.getChannelData(1) : i, o = n, s = Math.min(r, t.length);
	for (; o < s;) {
		let n = Math.min(4800, s - o), r = new Float32Array(n * 2);
		r.set(i.subarray(o, o + n), 0), r.set(a.subarray(o, o + n), n);
		let c = new AudioData({
			format: "f32-planar",
			sampleRate: t.sampleRate,
			numberOfFrames: n,
			numberOfChannels: 2,
			timestamp: Math.round(o * 1e6 / t.sampleRate),
			data: r
		});
		try {
			e.encode(c);
		} finally {
			c.close();
		}
		o += n;
	}
	return o;
}
var qr = 24;
async function Jr(e, t, n, r) {
	for (; e.encodeQueueSize > t;) {
		Z(n);
		let t = r?.();
		if (t) throw t;
		await new Promise((t) => {
			let n = () => {
				clearTimeout(r), e.removeEventListener?.("dequeue", n), t();
			}, r = setTimeout(n, 40);
			e.addEventListener?.("dequeue", n);
		});
	}
}
var Yr = class {
	parts = [];
	end = 0;
	write(e, t) {
		let n = e.byteLength, r = new Blob([e.slice()]);
		if (t === this.end) {
			this.parts.push({
				pos: t,
				blob: r
			}), this.end += n;
			return;
		}
		if (t > this.end) {
			this.parts.push({
				pos: this.end,
				blob: new Blob([new Uint8Array(t - this.end)])
			}), this.parts.push({
				pos: t,
				blob: r
			}), this.end = t + n;
			return;
		}
		let i = t, a = t + n, o = [];
		for (let e of this.parts) {
			let t = e.pos + e.blob.size;
			t <= i || e.pos >= a ? o.push(e) : (e.pos < i && o.push({
				pos: e.pos,
				blob: e.blob.slice(0, i - e.pos)
			}), t > a && o.push({
				pos: a,
				blob: e.blob.slice(a - e.pos)
			}));
		}
		o.push({
			pos: i,
			blob: r
		}), o.sort((e, t) => e.pos - t.pos), this.parts = o, this.end = Math.max(this.end, a);
	}
	toBlob(e) {
		return new Blob(this.parts.map((e) => e.blob), { type: e });
	}
};
async function Xr(e, t, n, r, i, a, o) {
	let s = new Yr(), c = new tt({
		onData: (e, t) => s.write(e, t),
		chunked: !0,
		chunkSize: 1 << 22
	}), l = Math.max(1, Math.round(t.duration * r)), u = new $t({
		target: c,
		video: {
			codec: "avc",
			width: e.w,
			height: e.h,
			frameRate: r
		},
		audio: {
			codec: n.audioCodec,
			numberOfChannels: 2,
			sampleRate: J
		},
		fastStart: {
			expectedVideoChunks: l + 4,
			expectedAudioChunks: Math.ceil(t.length / 960 * 1.1) + 64
		},
		firstTimestampBehavior: "offset"
	}), d = null, f = (e) => (t) => {
		d ||= new Rn(`Bộ mã hóa ${e} của trình duyệt báo lỗi: ${t?.message || t}`);
	}, p = new VideoEncoder({
		output: (e, t) => {
			try {
				u.addVideoChunk(e, t);
			} catch (e) {
				f("video")(e);
			}
		},
		error: f("video")
	}), m = new AudioEncoder({
		output: (e, t) => {
			try {
				u.addAudioChunk(e, t);
			} catch (e) {
				f("âm thanh")(e);
			}
		},
		error: f("âm thanh")
	}), h = () => d;
	try {
		try {
			p.configure($n(n.videoCodec, e.w, e.h, r, n.hw)), m.configure(er(n.audioCodecString));
		} catch (e) {
			throw new Rn(`Không khởi động được bộ mã hóa: ${e?.message || e}`);
		}
		let c = Q(e.w, e.h), l = $(c, !1), f = t.duration, g = Math.max(1, Math.round(f * r)), _ = Math.max(1, Math.round(r * 2)), v = Math.round(1e6 / r), y = ni(a), b = () => performance.now(), x = 0;
		for (let n = 0; n < g; n++) {
			if (Z(o), d) throw d;
			let s = n / r, u = b(), f = Math.min(t.length, Math.ceil((s + 1) * J));
			if (f > x) {
				x = Kr(m, t, x, f), await Jr(m, 20, o, h);
				let e = b();
				a.audioMs += e - u, u = e;
			}
			await Wr(e, s, r, o);
			let S = b();
			a.mediaMs += S - u, Ar(l, e, s), u = b(), a.drawMs += u - S;
			let C = new VideoFrame(c, {
				timestamp: Math.round(n * 1e6 / r),
				duration: v
			});
			try {
				p.encode(C, { keyFrame: n % _ === 0 });
			} finally {
				C.close();
			}
			S = b(), a.frameMs += S - u, await Jr(p, qr, o, h), u = b(), a.encodeWaitMs += u - S, a.frames = n + 1, n % 15 == 0 && Lr(e, s), i(.08 + .9 * ((n + 1) / g)), y((n + 1) / r), n % 3 == 0 && (await Vn(), a.yieldMs += b() - u);
		}
		y(g / r, !0);
		let S = b();
		if (x < t.length && Kr(m, t, x, t.length), a.audioMs += b() - S, S = b(), await Bn(Promise.all([p.flush(), m.flush()]), o), d) throw d;
		u.finalize();
		let C = s.toBlob("video/mp4");
		return a.muxMs += b() - S, C;
	} finally {
		for (let e of [p, m]) try {
			e.state !== "closed" && e.close();
		} catch {}
	}
}
function Zr(e, t) {
	try {
		let n = URL.createObjectURL(new Blob(["let id=0;onmessage=e=>{clearInterval(id);if(e.data>0){id=setInterval(()=>postMessage(0),e.data)}else{close()}}"], { type: "text/javascript" })), r = new Worker(n);
		return URL.revokeObjectURL(n), r.onmessage = t, r.postMessage(e), () => {
			r.postMessage(0), r.terminate();
		};
	} catch {
		let n = setInterval(t, e);
		return () => clearInterval(n);
	}
}
function Qr(e, t) {
	let n = new Set(Sr(e.spans, t).map(([e]) => e));
	e.media.forEach((r, i) => {
		if (r.kind !== "video" || r.failed || !r.ready) return;
		if (!n.has(i)) {
			r.el.paused || r.el.pause();
			return;
		}
		let a = Cr(e, i, t, r), o = Math.abs(r.el.currentTime - a);
		r.duration > 0 && (o = Math.min(o, r.duration - o)), r.el.paused ? (r.el.currentTime = a, r.el.play().catch(() => {})) : o > .3 && (r.el.currentTime = a);
	});
}
async function $r(e, t, n, r, i, a, o, s) {
	let c = Q(e.w, e.h, !0);
	c.setAttribute("aria-hidden", "true"), c.style.cssText = "position:fixed;left:-10000px;top:0;width:2px;height:2px;opacity:0;pointer-events:none", document.body.appendChild(c);
	let l = $(c, !1), u = window.AudioContext || window.webkitAudioContext, d = !s || s.state === "closed", f = d ? new u() : s, p = null, m = .08, h = null, g = null, _ = null, v = null;
	try {
		if (f.state !== "running" && (await Promise.race([f.resume(), new Promise((e) => setTimeout(e, 3e3))]), f.state !== "running")) throw Error("Trình duyệt đang chặn âm thanh nên chưa dựng được. Hãy bấm nút dựng video một lần nữa.");
		let s = e.media.filter((e) => e.kind === "video" && !e.failed && !e.blob).length;
		if (o && s) {
			let t = 0;
			await Ir(e, o, () => i(.08 + .12 * (++t / s))), m = .2;
		}
		await Promise.all([
			jr(e, 0),
			jr(e, 1),
			...e.media.slice(0, 3).map((e) => e.kind === "video" ? Mr(e, o) : Promise.resolve())
		]), Z(o);
		let u = c.captureStream(0), d = u.getVideoTracks()[0];
		d && typeof d.requestFrame == "function" || (u.getTracks().forEach((e) => e.stop()), u = c.captureStream(r), d = u.getVideoTracks()[0]), p = f.createMediaStreamDestination(), _ = f.createBufferSource(), _.buffer = t, _.connect(p), v = new MediaStream([d, ...p.stream.getAudioTracks()]);
		let y = Qn(e.w, e.h, r);
		g = new MediaRecorder(v, {
			mimeType: n.mimeType,
			videoBitsPerSecond: y,
			audioBitsPerSecond: kn
		});
		let b = [];
		g.ondataavailable = (e) => {
			e.data && e.data.size && b.push(e.data);
		};
		let x = Hn(g, ["stop"], ["error"], 0, void 0, "Bộ ghi video của trình duyệt báo lỗi.");
		x.catch(() => {});
		let S = t.duration;
		Qr(e, 0), Ar(l, e, 0), d.requestFrame?.(), g.start(1e3);
		let C = f.currentTime + .05;
		_.start(C), await new Promise((t, n) => {
			let s = !1, c = !1, u = (e) => {
				c || (c = !0, h?.(), h = null, o?.removeEventListener("abort", p), e ? n(e) : t());
			}, p = () => u(Y());
			if (o?.addEventListener("abort", p, { once: !0 }), o?.aborted) return p();
			h = Zr(1e3 / r, () => {
				if (!(s || c)) {
					s = !0;
					try {
						let t = Math.min(S, Math.max(0, f.currentTime - C)), [n] = Sr(e.spans, t)[0];
						jr(e, n), Gr(e, n, t);
						let r = performance.now();
						Pr(e, t, o);
						for (let [n] of Sr(e.spans, t)) {
							let t = e.media[n];
							t.kind === "video" && !t.ready && !t.failed && (t.missed = !0);
						}
						Qr(e, t);
						let s = performance.now();
						a.mediaMs += s - r, Ar(l, e, t);
						let c = performance.now();
						a.drawMs += c - s, d.requestFrame?.(), a.frameMs += performance.now() - c, a.frames++, Lr(e, t), i(m + (.98 - m) * (t / S)), t >= S && u();
					} catch (e) {
						u(e);
					} finally {
						s = !1;
					}
				}
			});
		});
		let ee = performance.now();
		a.slow = a.frames < .8 * t.duration * r, d.requestFrame?.(), await new Promise((e) => setTimeout(e, 250)), d.requestFrame?.(), g.state !== "inactive" && g.stop(), await x;
		let w = (g.mimeType || n.mimeType).split(";")[0] || (n.container === "mp4" ? "video/mp4" : "video/webm"), T = new Blob(b, { type: w });
		if (n.container === "webm" && (T = await ei(T, S * 1e3)), a.muxMs += performance.now() - ee, !T.size) throw Error("Bộ ghi video của trình duyệt không trả về dữ liệu.");
		return T;
	} finally {
		h?.();
		try {
			_?.stop();
		} catch {}
		try {
			g && g.state !== "inactive" && g.stop();
		} catch {}
		if (v?.getTracks().forEach((e) => e.stop()), d) f.close().catch(() => {});
		else try {
			_?.disconnect(), p?.disconnect();
		} catch {}
		c.remove(), c.width = 0, c.height = 0;
	}
}
async function ei(e, t) {
	try {
		let n = new Uint8Array(await e.slice(0, Math.min(e.size, 65536)).arrayBuffer()), r = 0, i = () => {
			let e = n[r], t = e & 128 ? 1 : e & 64 ? 2 : e & 32 ? 3 : e & 16 ? 4 : 0;
			if (!t) throw Error("id");
			let i = 0;
			for (let e = 0; e < t; e++) i = i * 256 + n[r + e];
			return r += t, i;
		}, a = () => {
			let e = n[r], t = 1, i = 128;
			for (; t <= 8 && !(e & i);) t++, i >>= 1;
			if (t > 8) throw Error("size");
			let a = e & i - 1, o = a === i - 1;
			for (let e = 1; e < t; e++) a = a * 256 + n[r + e], n[r + e] !== 255 && (o = !1);
			return r += t, {
				value: a,
				len: t,
				unknown: o
			};
		};
		if (i() !== 440786851) return e;
		let o = a();
		if (r += o.value, i() !== 408125543) return e;
		for (a(); r < n.length - 12;) {
			let o = i(), s = r, c = a(), l = r;
			if (o === 290298740 || o === 524531317) return e;
			if (o === 357149030) {
				if (c.unknown || l + c.value > n.length) return e;
				let o = 1e6;
				for (r = l; r < l + c.value;) {
					let t = i(), s = a();
					if (t === 17545) return e;
					if (t === 2807729) {
						let e = 0;
						for (let t = 0; t < s.value; t++) e = e * 256 + n[r + t];
						e > 0 && (o = e);
					}
					r += s.value;
				}
				let u = /* @__PURE__ */ new Uint8Array(11);
				u[0] = 68, u[1] = 137, u[2] = 136, new DataView(u.buffer).setFloat64(3, t * 1e6 / o);
				let d = c.value + u.length, f = /* @__PURE__ */ new Uint8Array(8);
				f[0] = 1;
				let p = d;
				for (let e = 7; e >= 1; e--) f[e] = p & 255, p = Math.floor(p / 256);
				let m = l + c.value;
				return new Blob([
					n.slice(0, s),
					f,
					n.slice(l, m),
					u,
					e.slice(m)
				], { type: e.type });
			}
			r = l + c.value;
		}
		return e;
	} catch {
		return e;
	}
}
function ti(e, t, n) {
	return {
		engine: "webcodecs",
		videoCodec: "",
		audioCodec: "",
		hardwareAcceleration: "n/a",
		width: e,
		height: t,
		fps: n,
		bitrate: Qn(e, t, n),
		frames: 0,
		durationSec: 0,
		totalMs: 0,
		loadMs: 0,
		mediaMs: 0,
		drawMs: 0,
		frameMs: 0,
		encodeWaitMs: 0,
		audioMs: 0,
		muxMs: 0,
		yieldMs: 0,
		realtimeFactor: 0,
		slow: !1,
		failedScenes: []
	};
}
function ni(e) {
	let t = performance.now(), n = !1;
	return (r, i = !1) => {
		let a = (performance.now() - t) / 1e3;
		!n && a >= 3 && (n = !0, r / a < 1 && (e.slow = !0)), i && a > .05 && r / a < 1 && (e.slow = !0);
	};
}
async function ri(e) {
	if (typeof window > "u" || typeof document > "u") throw Error("Bộ dựng video chỉ chạy trong trình duyệt.");
	Z(e.signal);
	let t = Array.isArray(e?.scenes) ? e.scenes : [];
	if (!t.length) throw Error("Chưa có cảnh nào để dựng video.");
	if (t.length > jn) throw Error(`Video có quá nhiều cảnh (tối đa ${jn}).`);
	if (!(e.audio instanceof Blob)) throw Error("Chưa có giọng đọc (tệp âm thanh).");
	let n = dr(ii(e.width, 1080, 160, 3840)), r = dr(ii(e.height, 1920, 160, 3840)), i = Math.round(ii(e.fps, 30, 10, 60)), a = e.subtitle !== !1, o = (e.aiLabel ?? Tn).toString().trim(), s = (e.brand?.name ?? "").toString().trim().slice(0, 60), c = -1, l = (t) => {
		let n = Math.max(0, Math.min(1, t));
		if (!(n < c + .004 && n < 1) && !(n <= c)) {
			c = n;
			try {
				e.onProgress?.(n);
			} catch {}
		}
	};
	l(0);
	let u = await Bn(or(n, r, i), e.signal);
	if (!u) throw Error("Trình duyệt này không dựng được video. Hãy dùng Chrome hoặc Edge bản mới trên máy tính, hoặc Safari bản mới.");
	let d = t.map((e) => String(e?.text ?? "").replace(/\s+/g, " ").trim()), f = performance.now(), p = ti(n, r, i), m = [], h = [], g = null, _ = zn(e.signal), v = _.ctrl.signal;
	try {
		let _ = Array.from(new Set((d.join(" ") + o + s).split(""))).join(""), [y, b, x] = await Promise.all([
			pr(e.audio, v),
			yr(t, 3, (e) => _r(e, n, r, v, m)),
			e.brand?.logo ? hr(e.brand.logo, v).then((e) => createImageBitmap(e)).catch((e) => {
				if (X(e)) throw e;
				return console.warn("[studio] Không tải được logo, bỏ qua logo.", e), null;
			}) : Promise.resolve(null),
			Bn(Gn(_), v)
		]);
		h.push(...b), g = x, Z(v), l(.06), p.loadMs = performance.now() - f;
		let S = y.duration, C = nn(d, S), ee = a ? C.flatMap((e, t) => mn(d[t], e.start, e.end, 7)) : [], w = {
			w: n,
			h: r,
			s: Math.min(n / 1080, r / 1920),
			spans: C,
			texts: d,
			media: h,
			cues: ee,
			overlay: null,
			subCache: {
				cue: null,
				canvas: null,
				y: 0
			},
			fallbackCache: /* @__PURE__ */ new Map()
		};
		w.overlay = Or(w, o, s, g), l(.08);
		let T, E, D = (e) => {
			e.kind === "webcodecs" ? (p.engine = "webcodecs", p.videoCodec = e.videoCodec, p.audioCodec = e.audioCodec === "aac" ? "mp4a.40.2" : "opus", p.hardwareAcceleration = e.hw) : (p.engine = "mediarecorder", p.videoCodec = e.mimeType, p.audioCodec = /mp4a/.test(e.mimeType) ? "mp4a" : e.container === "webm" ? "opus" : "theo trình duyệt", p.hardwareAcceleration = "n/a");
		}, te = () => {
			for (let e of [
				"mediaMs",
				"drawMs",
				"frameMs",
				"encodeWaitMs",
				"audioMs",
				"muxMs",
				"yieldMs",
				"frames"
			]) p[e] = 0;
		};
		if (D(u), u.kind === "webcodecs") try {
			try {
				T = await Xr(w, y, u, i, l, p, v);
			} catch (e) {
				if (!(e instanceof Rn) || u.hw !== "prefer-hardware") throw e;
				console.warn("[studio] Bộ mã hóa phần cứng lỗi, dựng lại với hardwareAcceleration mặc định.", e), u.hw = "no-preference", D(u), te(), p.fallbackFrom = e.message, c = -1, l(.08), Hr(w), T = await Xr(w, y, u, i, l, p, v);
			}
			E = "video/mp4";
		} catch (t) {
			if (!(t instanceof Rn)) throw t;
			let n = Yn() ? [...rr, ...ir].find((e) => Xn(e)) : void 0;
			if (!n) throw Error(`${t.message}. Hãy thử lại hoặc dùng trình duyệt khác.`);
			console.warn("[studio] WebCodecs lỗi, chuyển sang MediaRecorder.", t), c = -1, l(.08), Hr(w);
			let r = n.startsWith("video/mp4") ? "mp4" : "webm", a = {
				kind: "recorder",
				mimeType: n,
				container: r
			};
			D(a), te(), p.fallbackFrom = t.message, T = await $r(w, y, a, i, l, p, v, e.audioContext), E = r === "mp4" ? "video/mp4" : "video/webm";
		}
		else T = await $r(w, y, u, i, l, p, v, e.audioContext), E = u.container === "mp4" ? "video/mp4" : "video/webm";
		return l(1), p.failedScenes = t.map((e, t) => {
			let n = h[t], r = !!e?.media?.src, i = n.kind === "none" || n.kind === "image" && n.failed || n.kind === "video" && (n.failed || n.missed);
			return r && i ? t : -1;
		}).filter((e) => e >= 0), p.durationSec = S, p.totalMs = performance.now() - f, p.realtimeFactor = S / Math.max(.001, p.totalMs / 1e3), {
			blob: T,
			mime: E,
			durationSec: S,
			stats: p
		};
	} catch (e) {
		throw X(e) || v?.aborted ? Y() : e instanceof Error ? e : Error("Dựng video không thành công: " + String(e));
	} finally {
		_.ctrl.abort(), _.dispose();
		for (let e of h) e.kind === "image" ? (e.bitmap?.close(), e.bitmap = null) : e.kind === "video" && Nr(e);
		g?.close();
		for (let e of m) URL.revokeObjectURL(e);
	}
}
function ii(e, t, n, r) {
	let i = Number(e);
	return e == null || !Number.isFinite(i) ? t : Math.max(n, Math.min(r, i));
}
export { ur as canRenderMp4, lr as detectRenderPath, ei as fixWebmDuration, ri as renderVideo };
