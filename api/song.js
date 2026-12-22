/* The spare wheel of "Listen along" (js/os/listen.js), for the day no public server answers.
 * GET /api/song?title=...&artist=...   ->   { "id": "<YouTube video id>" }  or  { "id": null }
 *
 * Finds the video with the official YouTube Data API. It only works once a key is set in Vercel
 * (Settings, Environment Variables): YOUTUBE_API_KEY. Without it, it answers 503 and nothing else changes.
 * YouTube allows 100 searches a day, so: only the song I'm listening to right now is ever looked up,
 * and the answer is kept by Vercel for a month (one search per song, however many visitors). */
const DISCORD_ID = "1198196468272603196";
const DAY = 86400;

const norm = s => (s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[([](feat|ft)[^)\]]*[)\]]/g, " ").replace(/[^\p{L}\p{N}]+/gu, " ").trim();
const plain = s => (s || "").replace(/&#39;/g, "'").replace(/&quot;/g, "\"").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");
const seconds = s => { const m = /^P(?:(\d+)D)?T?(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/.exec(s || ""); return m ? (+m[1] || 0) * DAY + (+m[2] || 0) * 3600 + (+m[3] || 0) * 60 + (+m[4] || 0) : 0; };

/* what I'm playing, same rules as the site: Spotify, or any app that says "listening" */
async function nowPlaying() {
	const r = await fetch("https://api.lanyard.rest/v1/users/" + DISCORD_ID, { signal: AbortSignal.timeout(5000) });
	const p = (await r.json()).data || {};
	const a = p.listening_to_spotify && p.spotify ? { title: p.spotify.song, t: p.spotify.timestamps } : (p.activities || []).filter(x => x.type === 2 && x.details).map(x => ({ title: x.details, t: x.timestamps }))[0];
	return a ? { title: a.title, length: a.t && a.t.start && a.t.end ? (a.t.end - a.t.start) / 1000 : 0 } : null;
}

async function youtube(path, params) {
	const r = await fetch(`https://www.googleapis.com/youtube/v3/${path}?` + new URLSearchParams({ ...params, key: process.env.YOUTUBE_API_KEY }), { signal: AbortSignal.timeout(6000) });
	if (!r.ok) throw new Error("youtube " + r.status);
	return (await r.json()).items || [];
}

/* 0: not this song. The title must appear as whole words, and one of the artists somewhere */
function score(v, title, artist, length) {
	const want = norm(title), name = norm(v.title), hay = ` ${norm(v.channel)} ${name} `;
	if (!want || !` ${name} `.includes(` ${want} `)) return 0;
	const names = artist.split(/,|&|;|\bx\b|\bfeat\.?|\bft\.?/i).map(norm).filter(Boolean), hits = names.filter(a => hay.includes(` ${a} `) || hay.replace(/ /g, "").includes(a.replace(/ /g, ""))).length;
	if (names.length && !hits) return 0;
	let s = 3 + hits * 2 + (name === want ? 2 : 0) + (/ - Topic$/.test(v.channel) ? 2 : 0);
	if (/\b(cover|karaoke|remix|sped up|slowed|nightcore|reaction|live|instrumental|8d)\b/i.test(v.title) && !/\b(cover|karaoke|remix|sped up|slowed|nightcore|reaction|live|instrumental|8d)\b/i.test(title)) s -= 4;
	/* the right length is what keeps us in step */
	if (length && v.length) { const d = Math.abs(v.length - length); s += d <= 3 ? 5 : d <= 10 ? 2 : d > 60 ? -4 : 0; }
	return s;
}

module.exports = async (req, res) => {
	const out = (code, data, keep) => {
		res.setHeader("Access-Control-Allow-Origin", "*");
		res.setHeader("Cache-Control", keep ? `public, max-age=0, s-maxage=${keep}` : "no-store");
		res.status(code).json(data);
	};
	const q = new URL(req.url, "https://ayka.dev").searchParams, title = (q.get("title") || "").slice(0, 200), artist = (q.get("artist") || "").slice(0, 200);
	if (req.method !== "GET" || !title) return out(400, { error: "title is missing" });
	if (!process.env.YOUTUBE_API_KEY) return out(503, { error: "YOUTUBE_API_KEY is not set" });
	try {
		const now = await nowPlaying();
		if (!now || norm(now.title) !== norm(title)) return out(404, { error: "not playing right now" });
		const found = await youtube("search", { part: "snippet", type: "video", videoEmbeddable: "true", maxResults: "10", q: `${title} ${artist}`.trim() });
		const list = found.filter(x => x.id && x.id.videoId).map(x => ({ id: x.id.videoId, title: plain(x.snippet.title), channel: plain(x.snippet.channelTitle), length: 0 }));
		if (list.length) {
			const info = await youtube("videos", { part: "contentDetails", id: list.map(v => v.id).join() }).catch(() => []);
			info.forEach(x => { const v = list.find(k => k.id === x.id); if (v) v.length = seconds(x.contentDetails.duration); });
		}
		const best = list.map(v => [score(v, title, artist, now.length), v]).filter(x => x[0] > 0).sort((a, b) => b[0] - a[0])[0];
		return out(200, { id: best ? best[1].id : null }, best ? 30 * DAY : DAY);
	} catch (e) {
		console.error(e);
		return out(502, { error: "the search failed" });
	}
};
