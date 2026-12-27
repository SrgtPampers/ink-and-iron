import * as Phaser from "phaser";
// \0vite/modulepreload-polyfill.js
(function polyfill() {
	const relList = document.createElement("link").relList;
	if (relList && relList.supports && relList.supports("modulepreload")) return;
	for (const link of document.querySelectorAll("link[rel=\"modulepreload\"]")) processPreload(link);
	new MutationObserver((mutations) => {
		for (const mutation of mutations) {
			if (mutation.type !== "childList") continue;
			for (const node of mutation.addedNodes) if (node.tagName === "LINK" && node.rel === "modulepreload") processPreload(node);
		}
	}).observe(document, {
		childList: true,
		subtree: true
	});
	function getFetchOpts(link) {
		const fetchOpts = {};
		if (link.integrity) fetchOpts.integrity = link.integrity;
		if (link.referrerPolicy) fetchOpts.referrerPolicy = link.referrerPolicy;
		if (link.crossOrigin === "use-credentials") fetchOpts.credentials = "include";
		else if (link.crossOrigin === "anonymous") fetchOpts.credentials = "omit";
		else fetchOpts.credentials = "same-origin";
		return fetchOpts;
	}
	function processPreload(link) {
		if (link.ep) return;
		link.ep = true;
		const fetchOpts = getFetchOpts(link);
		fetch(link.href, fetchOpts).catch(() => {});
	}
})();
// src/audio/music.ts
var TRACKS = [
	"title",
	"explore",
	"camp",
	"battle",
	"boss",
	"grukk"
];
var STINGS = [
	"victory",
	"defeat",
	"pass",
	"fail",
	"recruit"
];
/** Loaded during boot; the rest stream in while the title screen is up. */
var BOOT_TRACKS = ["title"];
var MUSIC_VOL = .5;
var STING_VOL = .8;
/** Music level while a sting plays. */
var DUCK = .3;
var MUTE_KEY = "roguelite.muted";
/** Ogg first (gapless loops), MP3 for Safari. */
function audioUrls(key) {
	return [`audio/${key}.ogg`, `audio/${key}.mp3`];
}
/**
* Game-wide music: one looping track at a time with cross-fades, plus stings that duck it.
* Fades run on the game's step event, so they carry on across scene changes.
* Browsers keep audio locked until the first tap; whatever was asked for starts then.
*/
var Music = class {
	game;
	want = null;
	cur = null;
	fading = [];
	duck = 1;
	duckUntil = 0;
	clock = 0;
	muted = false;
	init(game) {
		if (this.game) return;
		this.game = game;
		try {
			this.muted = localStorage.getItem(MUTE_KEY) === "1";
		} catch {}
		game.sound.mute = this.muted;
		game.sound.pauseOnBlur = true;
		game.events.on(Phaser.Core.Events.STEP, (_t, dt) => this.step(dt));
		game.sound.once(Phaser.Sound.Events.UNLOCKED, () => this.apply(1.5));
		game.cache.audio.events.on(Phaser.Cache.Events.ADD, () => this.apply(1.5));
	}
	get locked() {
		return !!this.game?.sound.locked;
	}
	/** Cross-fade to `key` (no-op if it's already playing). */
	play(key, fade = 1.5) {
		this.want = key;
		this.apply(fade);
	}
	/** Fade the music out. */
	stop(fade = 1) {
		this.want = null;
		this.apply(fade);
	}
	/** Play a one-shot cue over the music, which dips while it sounds. */
	sting(key) {
		const g = this.game;
		if (!g || g.sound.locked || !g.cache.audio.exists(`sting_${key}`)) return;
		const s = g.sound.add(`sting_${key}`, { volume: STING_VOL });
		s.once(Phaser.Sound.Events.COMPLETE, () => s.destroy());
		s.play();
		this.duckUntil = this.clock + Math.max(800, s.duration * 1e3 - 400);
	}
	toggleMute() {
		this.muted = !this.muted;
		if (this.game) this.game.sound.mute = this.muted;
		try {
			localStorage.setItem(MUTE_KEY, this.muted ? "1" : "0");
		} catch {}
		return this.muted;
	}
	apply(fade) {
		const g = this.game;
		if (!g || g.sound.locked) return;
		if ((this.cur?.key ?? null) === this.want) return;
		const key = this.want;
		if (key && !g.cache.audio.exists(`music_${key}`)) return;
		if (this.cur) {
			this.cur.target = 0;
			this.cur.rate = Math.max(this.cur.vol, .01) / Math.max(fade, .05);
			this.fading.push(this.cur);
			this.cur = null;
		}
		if (!key) return;
		const snd = g.sound.add(`music_${key}`, {
			loop: true,
			volume: 0
		});
		snd.play();
		this.cur = {
			key,
			snd,
			vol: 0,
			target: MUSIC_VOL,
			rate: MUSIC_VOL / Math.max(fade, .05)
		};
	}
	step(dtMs) {
		this.clock += dtMs;
		const dt = dtMs / 1e3;
		const duckTo = this.clock < this.duckUntil ? DUCK : 1;
		this.duck += Math.sign(duckTo - this.duck) * Math.min(Math.abs(duckTo - this.duck), dt * (duckTo < this.duck ? 4 : 1.2));
		const ease = (v) => {
			const d = v.target - v.vol;
			v.vol += Math.sign(d) * Math.min(Math.abs(d), v.rate * dt);
			v.snd.volume = v.vol * this.duck;
		};
		if (this.cur) ease(this.cur);
		this.fading = this.fading.filter((v) => {
			ease(v);
			if (v.vol > 0) return true;
			v.snd.stop();
			v.snd.destroy();
			return false;
		});
	}
};
var music = new Music();
/** Bold black-and-white ink look: paper, ink, and red only for health, damage and orders. */
var INK = 986380;
var PAPER = 0xf1ede4;
var RED = 0xa3261a;
var INK_CSS = "#0f0d0c";
var PAPER_CSS = "#f1ede4";
var RED_CSS = "#a3261a";
var COLORS = {
	bg: INK,
	panel: 1841431,
	panelEdge: 4867136,
	text: PAPER_CSS,
	dim: "#b9b1a3",
	hp: RED,
	hpBack: 2761761,
	block: 6989528,
	energy: PAPER,
	good: "#a8d8a0",
	bad: "#ff7a6b"
};
var ASPECT = {
	might: {
		name: "Might",
		color: 0xb5473a,
		css: "#e27a6c"
	},
	finesse: {
		name: "Finesse",
		color: 4165475,
		css: "#7fd3a1"
	},
	wits: {
		name: "Wits",
		color: 4680112,
		css: "#8fb0f0"
	},
	presence: {
		name: "Presence",
		color: 0xb98a2a,
		css: "#f0c872"
	}
};
/** Body text (rules, labels) and display lettering (names, numbers, titles). */
var FONT = "\"IM Fell English\", Georgia, serif";
var DISPLAY = "\"Pirata One\", Georgia, serif";
/** Text with high-DPI rendering so it stays crisp when the canvas is scaled up on phones.
*  Big bold text is set in the display face instead of a faked bold. */
function txt(scene, x, y, s, size = 16, color = COLORS.text, extra = {}) {
	const style = {
		fontFamily: FONT,
		fontSize: `${size}px`,
		color,
		resolution: 2,
		...extra
	};
	if (extra.fontStyle === "bold" && size >= 20) {
		style.fontFamily = DISPLAY;
		style.fontStyle = "normal";
		style.fontSize = `${Math.round(size * 1.08)}px`;
	}
	return scene.add.text(x, y, s, style);
}
/** Display lettering (Pirata One). */
function disp(scene, x, y, s, size = 18, color = COLORS.text, extra = {}) {
	return scene.add.text(x, y, s, {
		fontFamily: DISPLAY,
		fontSize: `${size}px`,
		color,
		resolution: 2,
		...extra
	});
}
/** Ink text with a paper halo, for labels drawn over the light arena. */
var HALO = {
	stroke: PAPER_CSS,
	strokeThickness: 4
};
/** UI pieces are exported at 2x; this places one at its natural size times `s`. */
function piece(scene, key, x, y, s = 1) {
	return scene.add.image(x, y, key).setScale(.5 * s);
}
function hiDpi(scene) {
	scene.cameras.main.setZoom(2).centerOn(480, 270);
}
/** Darkened arena behind menus and encounter screens. */
function backdrop(scene, tint = 5921370) {
	hiDpi(scene);
	return scene.add.image(480, 270, "arena").setDisplaySize(960, 540).setTint(tint).setDepth(-10);
}
/** A dry-brush stroke button. `ink` = black stroke with paper text (for use over the light arena). */
function button(scene, x, y, label, onClick, w = 150, h = 46, ink = false) {
	const c = scene.add.container(x, y);
	const bg = scene.add.image(0, 0, ink ? "brush_ink" : "brush_paper").setDisplaySize(w * 1.12, h * 1.4);
	const t = disp(scene, 0, 1, label, Math.min(24, Math.round(h * .46)), ink ? PAPER_CSS : INK_CSS).setOrigin(.5);
	c.add([bg, t]).setSize(w, h).setInteractive({ useHandCursor: true });
	c.on("pointerover", () => c.setScale(1.05));
	c.on("pointerout", () => c.setScale(1));
	c.on("pointerup", onClick);
	return c;
}
// src/scenes/BootScene.ts
var UI = [
	"card_normal",
	"card_order",
	"card_curse",
	"art_strike",
	"art_guard",
	"art_volley",
	"art_curse",
	"art_bash",
	"art_read",
	"art_heal",
	"art_banner",
	"art_oath",
	"bar_ink",
	"bar_paper",
	"bar_red",
	"band",
	"blot_paper",
	"blot_ink",
	"brush_ink",
	"brush_paper"
];
var ICONS = [
	"sword",
	"shield",
	"up",
	"drop",
	"skull"
];
var MAP_UI = [
	"hex_open",
	"hex_done",
	"hex_fog",
	"hex_reach",
	"hex_here",
	...[
		"wilds",
		"road",
		"start",
		"town",
		"camp",
		"lair",
		"elite",
		"ruins",
		"shrine",
		"boss"
	].map((k) => `mapic_${k}`)
];
/** Regions with their own battle background so far. */
var BG_REGIONS = [
	"forest",
	"mire",
	"camp"
];
var ART$2 = [
	"fighter",
	"warlord",
	"paladin",
	"wren",
	"aldo",
	"korga",
	"goblin",
	"slime",
	"wolf",
	"brute",
	"warchief",
	"spider",
	"archer",
	"drowned",
	"shaman"
];
/** Loads the ink art and UI pieces, then opens the title screen. */
var BootScene = class extends Phaser.Scene {
	constructor() {
		super("Boot");
	}
	preload() {
		hiDpi(this);
		const bar = this.add.rectangle(330, 270, 0, 6, 0xf1ede4).setOrigin(0, .5);
		this.add.text(480, 246, "Inking…", {
			fontFamily: "Georgia, serif",
			fontSize: "18px",
			color: PAPER_CSS,
			resolution: 2
		}).setOrigin(.5);
		this.load.on("progress", (p) => bar.setSize(300 * p, 6));
		this.load.image("arena", "art/arena.jpg");
		for (const r of BG_REGIONS) this.load.image(`bg_${r}`, `art/bg_${r}.jpg`);
		this.load.image("parchment", "art/parchment.jpg");
		for (const k of ART$2) this.load.image(k, `art/${k}.png`);
		for (const k of UI) this.load.image(k, `ui/${k}.png`);
		for (const k of MAP_UI) this.load.image(k, `ui/${k}.png`);
		for (const k of BOOT_TRACKS) this.load.audio(`music_${k}`, audioUrls(`music_${k}`));
		for (const k of STINGS) this.load.audio(`sting_${k}`, audioUrls(`sting_${k}`));
		for (const k of ICONS) for (const t of [
			"ink",
			"red",
			"paper"
		]) this.load.image(`ic_${k}_${t}`, `ui/ic_${k}_${t}.png`);
	}
	create() {
		this.scene.launch("Hud");
		this.scene.start("Title");
	}
};
// src/game/companions.ts
var COMPANIONS = {
	archer: {
		id: "archer",
		name: "Wren",
		title: "Archer",
		hp: 18,
		checkBonus: "finesse",
		blurb: "Picks off the weak and pins down the strong.",
		moves: [{
			name: "Aimed Shot",
			intent: ["attack"],
			effects: [{
				kind: "damage",
				amount: 4,
				to: "weakestEnemy"
			}]
		}, {
			name: "Pinning Shot",
			intent: ["attack", "debuff"],
			effects: [{
				kind: "damage",
				amount: 2,
				to: "strongestEnemy"
			}, {
				kind: "status",
				status: "weak",
				amount: 1,
				to: "strongestEnemy"
			}]
		}],
		orders: ["volley", "coveringFire"]
	},
	cleric: {
		id: "cleric",
		name: "Aldo",
		title: "Cleric",
		hp: 22,
		checkBonus: "presence",
		blurb: "Keeps the party standing.",
		moves: [{
			name: "Mend",
			intent: ["heal"],
			effects: [{
				kind: "heal",
				amount: 3,
				to: "weakestAlly"
			}]
		}, {
			name: "Ward",
			intent: ["defend"],
			effects: [{
				kind: "block",
				amount: 4,
				to: "hero"
			}]
		}],
		orders: ["sanctuary", "prayer"]
	},
	merc: {
		id: "merc",
		name: "Korga",
		title: "Mercenary",
		hp: 30,
		checkBonus: "might",
		blurb: "Hits hard and draws enemy blows.",
		moves: [{
			name: "Hack",
			intent: ["attack"],
			effects: [{
				kind: "damage",
				amount: 5,
				to: "strongestEnemy"
			}]
		}, {
			name: "Shield Wall",
			intent: ["defend"],
			effects: [{
				kind: "block",
				amount: 6,
				to: "self"
			}, {
				kind: "taunt",
				who: "self"
			}]
		}],
		orders: ["holdTheLine", "charge"]
	}
};
var ALL_COMPANIONS = Object.keys(COMPANIONS);
// src/game/enemies.ts
var ENEMIES = {
	goblin: {
		id: "goblin",
		name: "Goblin Cutthroat",
		hp: [20, 24],
		pattern: "random-no-repeat",
		moves: [{
			name: "Stab",
			intent: ["attack"],
			effects: [{
				kind: "damage",
				amount: 8
			}]
		}, {
			name: "Dirty Trick",
			intent: ["attack", "debuff"],
			effects: [{
				kind: "damage",
				amount: 5
			}, {
				kind: "status",
				status: "weak",
				amount: 1,
				to: "target"
			}]
		}]
	},
	slime: {
		id: "slime",
		name: "Bog Slime",
		hp: [40, 44],
		pattern: "cycle",
		moves: [{
			name: "Slam",
			intent: ["attack"],
			effects: [{
				kind: "damage",
				amount: 13
			}]
		}, {
			name: "Ooze",
			intent: ["defend", "buff"],
			effects: [{
				kind: "block",
				amount: 9
			}, {
				kind: "status",
				status: "strength",
				amount: 2,
				to: "self"
			}]
		}]
	},
	wolf: {
		id: "wolf",
		name: "Dire Wolf",
		hp: [32, 36],
		pattern: "cycle",
		moves: [
			{
				name: "Bite",
				intent: ["attack"],
				effects: [{
					kind: "damage",
					amount: 8
				}]
			},
			{
				name: "Maul",
				intent: ["attack"],
				effects: [{
					kind: "damage",
					amount: 4,
					times: 3
				}]
			},
			{
				name: "Howl",
				intent: ["buff"],
				effects: [{
					kind: "status",
					status: "strength",
					amount: 2,
					to: "self"
				}]
			}
		]
	},
	brute: {
		id: "brute",
		name: "Bandit Brute",
		hp: [64, 68],
		pattern: "cycle",
		moves: [
			{
				name: "Jab",
				intent: ["attack"],
				effects: [{
					kind: "damage",
					amount: 10
				}]
			},
			{
				name: "Brace",
				intent: ["defend", "debuff"],
				effects: [{
					kind: "block",
					amount: 14
				}, {
					kind: "status",
					status: "vulnerable",
					amount: 2,
					to: "target"
				}]
			},
			{
				name: "Crush",
				intent: ["attack"],
				effects: [{
					kind: "damage",
					amount: 20
				}]
			}
		]
	},
	shaman: {
		id: "shaman",
		name: "Goblin Shaman",
		hp: [22, 26],
		pattern: "cycle",
		moves: [
			{
				name: "Mend",
				desc: "Mend: heals every goblin 6",
				intent: ["buff"],
				effects: [{
					kind: "aid",
					heal: 6
				}]
			},
			{
				name: "Hex",
				intent: ["debuff"],
				effects: [{
					kind: "status",
					status: "vulnerable",
					amount: 2,
					to: "target"
				}]
			},
			{
				name: "Bone Ward",
				desc: "Bone Ward: every goblin Blocks 6",
				intent: ["defend"],
				effects: [{
					kind: "aid",
					block: 6
				}]
			},
			{
				name: "Spirit Bolt",
				intent: ["attack"],
				effects: [{
					kind: "damage",
					amount: 7
				}]
			}
		]
	},
	spider: {
		id: "spider",
		name: "Giant Spider",
		hp: [30, 34],
		pattern: "cycle",
		moves: [
			{
				name: "Spin Web",
				intent: ["debuff"],
				effects: [{
					kind: "status",
					status: "weak",
					amount: 2,
					to: "target"
				}, {
					kind: "block",
					amount: 5
				}]
			},
			{
				name: "Venom Bite",
				intent: ["attack"],
				effects: [{
					kind: "damage",
					amount: 11
				}]
			},
			{
				name: "Skitter",
				intent: ["attack", "defend"],
				effects: [{
					kind: "damage",
					amount: 5
				}, {
					kind: "block",
					amount: 6
				}]
			}
		]
	},
	archer: {
		id: "archer",
		name: "Bandit Archer",
		hp: [24, 28],
		pattern: "cycle",
		moves: [
			{
				name: "Aimed Shot",
				aim: "companion",
				intent: ["attack"],
				effects: [{
					kind: "damage",
					amount: 9
				}]
			},
			{
				name: "Fall Back",
				intent: ["defend"],
				effects: [{
					kind: "block",
					amount: 8
				}]
			},
			{
				name: "Volley",
				aim: "companion",
				intent: ["attack"],
				effects: [{
					kind: "damage",
					amount: 4,
					times: 2
				}]
			}
		]
	},
	drowned: {
		id: "drowned",
		name: "Drowned Dead",
		hp: [26, 30],
		pattern: "cycle",
		rise: {
			at: .5,
			shout: "Rises from the bog!"
		},
		moves: [
			{
				name: "Clutch",
				intent: ["attack", "debuff"],
				effects: [{
					kind: "damage",
					amount: 5
				}, {
					kind: "status",
					status: "weak",
					amount: 1,
					to: "target"
				}]
			},
			{
				name: "Drag Under",
				intent: ["attack"],
				effects: [{
					kind: "damage",
					amount: 10
				}]
			},
			{
				name: "Bog Moan",
				intent: ["buff"],
				effects: [{
					kind: "status",
					status: "strength",
					amount: 2,
					to: "self"
				}]
			}
		]
	},
	runt: {
		id: "runt",
		name: "Goblin Runt",
		art: "goblin",
		hp: [11, 13],
		pattern: "random-no-repeat",
		moves: [{
			name: "Stab",
			intent: ["attack"],
			effects: [{
				kind: "damage",
				amount: 5
			}]
		}, {
			name: "Jeer",
			intent: ["debuff"],
			effects: [{
				kind: "status",
				status: "weak",
				amount: 1,
				to: "target"
			}]
		}]
	},
	warchief: {
		id: "warchief",
		name: "Grukk the Warchief",
		hp: [66, 70],
		pattern: "cycle",
		boss: true,
		moves: [
			{
				name: "War Drum",
				desc: "War Drum: goblins +1 Strength",
				intent: ["buff"],
				effects: [{
					kind: "rally",
					amount: 1
				}, {
					kind: "block",
					amount: 5
				}]
			},
			{
				name: "Bone Club",
				intent: ["attack"],
				effects: [{
					kind: "damage",
					amount: 11
				}]
			},
			{
				name: "Call the Horde",
				desc: "Call the Horde: Block + goblins",
				intent: ["defend", "buff"],
				effects: [{
					kind: "block",
					amount: 8
				}, {
					kind: "summon",
					enemy: "runt",
					max: 2
				}]
			}
		],
		phase2: {
			at: .5,
			shout: "Grukk drops the drum!",
			strength: 1,
			moves: [
				{
					name: "Cleaver",
					intent: ["attack"],
					effects: [{
						kind: "damage",
						amount: 14
					}]
				},
				{
					name: "Rampage",
					intent: ["attack"],
					effects: [{
						kind: "damage",
						amount: 4,
						times: 3
					}]
				},
				{
					name: "Roar",
					desc: "Roar: Block + goblins",
					intent: ["defend", "buff"],
					effects: [{
						kind: "block",
						amount: 10
					}, {
						kind: "summon",
						enemy: "runt",
						max: 2
					}]
				}
			]
		}
	}
};
/** Placeholder run structure until the hex map exists: escalating fights. */
var GAUNTLET = [
	["goblin"],
	["wolf"],
	["goblin", "goblin"],
	["slime", "goblin"],
	["brute"]
];
// src/game/rng.ts
function makeRng(seed) {
	let a = seed >>> 0;
	return () => {
		a = a + 0x6d2b79f5 >>> 0;
		let t = a;
		t = Math.imul(t ^ t >>> 15, t | 1);
		t ^= t + Math.imul(t ^ t >>> 7, t | 61);
		return ((t ^ t >>> 14) >>> 0) / 4294967296;
	};
}
function randInt(rng, min, max) {
	return min + Math.floor(rng() * (max - min + 1));
}
function shuffle(rng, items) {
	const a = items.slice();
	for (let i = a.length - 1; i > 0; i--) {
		const j = Math.floor(rng() * (i + 1));
		[a[i], a[j]] = [a[j], a[i]];
	}
	return a;
}
function pickN(rng, items, n) {
	return shuffle(rng, items).slice(0, n);
}
var HERO = "hero";
/** Enemies get this much extra max HP per companion in the party, so fights stay tense as the party grows. */
var ENEMY_HP_PER_COMPANION = .3;
/** What each oath asks and what keeping it is worth. */
var OATHS = {
	valor: {
		name: "Oath of Valor",
		text: "deal 12 damage yourself this turn",
		reward: 3
	},
	mercy: {
		name: "Oath of Mercy",
		text: "play no more attacks this turn",
		reward: 1
	},
	protection: {
		name: "Oath of Protection",
		text: "no one in your party loses HP this round",
		reward: 3
	},
	vengeance: {
		name: "Oath of Vengeance",
		text: "slay an enemy before your next turn",
		reward: 3
	}
};
var TICKING = ["vulnerable", "weak"];
function attackDamage(attacker, defender, base) {
	let d = base + (attacker.statuses.strength ?? 0);
	if (attacker.statuses.weak) d *= .75;
	if (defender.statuses.vulnerable) d *= 1.5;
	return Math.max(0, Math.floor(d));
}
var Combat = class {
	player;
	companions;
	enemies;
	drawPile;
	hand = [];
	discard = [];
	turn = 0;
	outcome = "ongoing";
	events = [];
	/** Ally that all enemy attacks go to this round, if any. */
	taunter = null;
	/** Running totals for balance tuning: damage dealt to enemies by the hero vs companions (orders count as companion). */
	stats = {
		heroDamage: 0,
		allyDamage: 0,
		allyHealBlock: 0,
		damageTakenByHero: 0,
		damageTakenByAllies: 0
	};
	/** Enemies a companion has hit since the player's turn began (for flanking). */
	flanked = /* @__PURE__ */ new Set();
	/** The oath sworn this turn, with what's needed to judge it. */
	oath = null;
	rng;
	earnsGrit;
	constructor(opts) {
		this.rng = opts.rng;
		this.earnsGrit = !!opts.grit;
		this.player = {
			side: HERO,
			name: opts.heroName ?? "Fighter",
			hp: opts.hp,
			maxHp: opts.maxHp,
			block: 0,
			statuses: { ...opts.heroStatuses },
			energy: 0,
			maxEnergy: 3
		};
		this.companions = (opts.party ?? []).map((m) => ({
			side: `ally:${m.id}`,
			name: COMPANIONS[m.id].name,
			def: COMPANIONS[m.id],
			hp: m.hp,
			maxHp: m.maxHp,
			block: 0,
			statuses: {},
			nextMove: 0,
			lastMove: -1
		}));
		this.enemies = opts.enemies.map((def, i) => this.makeEnemy(def, i));
		this.drawPile = shuffle(this.rng, opts.deck);
		this.startPlayerTurn();
	}
	/** Bonus each companion action gets right now from the hero's Inspiration. */
	get grit() {
		return this.player.statuses.grit ?? 0;
	}
	get inspiration() {
		return this.player.statuses.inspiration ?? 0;
	}
	/** The Paladin's holy power: added to every radiant effect. */
	get radiance() {
		return this.player.statuses.radiance ?? 0;
	}
	/** Short progress line for the sworn oath, for the UI. */
	oathProgress() {
		const o = this.oath;
		if (!o) return null;
		if (o.id === "valor") return `${OATHS.valor.name}: ${Math.min(o.damage, 12)}/12 damage`;
		if (o.id === "mercy") return o.attacks ? `${OATHS.mercy.name}: broken` : `${OATHS.mercy.name}: no attacks`;
		if (o.id === "protection") return o.hurt ? `${OATHS.protection.name}: broken` : `${OATHS.protection.name}: guard everyone`;
		return o.kills ? `${OATHS.vengeance.name}: kept` : `${OATHS.vengeance.name}: slay a foe`;
	}
	get livingEnemies() {
		return this.enemies.filter((e) => e.hp > 0);
	}
	get livingCompanions() {
		return this.companions.filter((c) => c.hp > 0);
	}
	/** Hero plus companions still standing. */
	get allies() {
		return [this.player, ...this.livingCompanions];
	}
	enemy(uid) {
		return this.enemies.find((e) => e.uid === uid);
	}
	companion(id) {
		return this.companions.find((c) => c.def.id === id);
	}
	bySide(side) {
		if (side === "hero") return this.player;
		return [...this.companions, ...this.enemies].find((c) => c.side === side);
	}
	alive(side) {
		return !!side && (this.bySide(side)?.hp ?? 0) > 0;
	}
	intentOf(e) {
		return e.def.moves[e.nextMove];
	}
	/** Who an enemy will actually hit, accounting for taunts (including a companion's upcoming Shield Wall). */
	attackTargetOf(e) {
		let t = this.taunter;
		if (!this.alive(t)) {
			const pending = this.livingCompanions.find((c) => this.intentOf(c).effects.some((x) => x.kind === "taunt"));
			t = pending ? pending.side : null;
		}
		const side = this.alive(t) ? t : this.alive(e.aim) ? e.aim : HERO;
		return this.bySide(side);
	}
	/** Damage the enemy's next move will deal right now, after modifiers. */
	previewIntentDamage(e) {
		const hit = this.intentOf(e).effects.find((x) => x.kind === "damage");
		if (!hit || hit.kind !== "damage") return null;
		const target = this.attackTargetOf(e);
		return {
			perHit: attackDamage(e, target, hit.amount),
			times: hit.times ?? 1,
			target
		};
	}
	canPlay(handIndex) {
		const c = this.hand[handIndex];
		if (this.outcome !== "ongoing" || !c || c.def.unplayable || c.def.cost > this.player.energy) return false;
		return c.def.effects.every((e) => {
			if (e.kind === "revive") return this.companions.some((m) => m.hp <= 0);
			if (e.kind === "oath") return !this.oath;
			if (e.kind === "commandAll") return this.livingCompanions.length > 0;
			const needs = e.kind === "command" ? e.companion : e.kind === "taunt" && e.who !== "self" ? e.who : e.kind === "block" ? e.ally : void 0;
			return !needs || (this.companion(needs)?.hp ?? 0) > 0;
		});
	}
	/** Why a card can't be played, for the UI. */
	whyNot(handIndex) {
		const c = this.hand[handIndex];
		if (!c || this.canPlay(handIndex)) return null;
		if (c.def.unplayable) return "Curses can’t be played";
		if (c.def.cost > this.player.energy) return "Not enough energy";
		if (c.def.effects.some((e) => e.kind === "revive")) return "Nobody is down";
		if (c.def.effects.some((e) => e.kind === "oath")) return "One oath per turn";
		if (c.def.effects.some((e) => e.kind === "commandAll")) return "You have no companions standing";
		return "That companion is down";
	}
	/** Play a card. Returns false if it couldn't be played. */
	play(handIndex, targetUid) {
		if (!this.canPlay(handIndex)) return false;
		const card = this.hand[handIndex];
		let target;
		if (card.def.targeted) {
			const alive = this.livingEnemies;
			target = targetUid === void 0 ? alive.length === 1 ? alive[0] : void 0 : this.enemy(targetUid);
			if (!target || target.hp <= 0) return false;
		}
		this.player.energy -= card.def.cost;
		this.hand.splice(handIndex, 1);
		if (this.oath && card.def.type === "attack") this.oath.attacks++;
		for (const eff of card.def.effects) {
			if (this.livingEnemies.length === 0) break;
			this.resolve(eff, this.player, target);
		}
		if (card.def.type !== "power" && !card.def.exhaust) this.discard.push(card);
		this.checkOutcome();
		return true;
	}
	endTurn() {
		if (this.outcome !== "ongoing") return;
		this.discard.push(...this.hand);
		this.hand = [];
		this.tick(this.player);
		if (this.oath?.id === "valor") this.judgeOath(this.oath.damage >= 12);
		else if (this.oath?.id === "mercy") this.judgeOath(this.oath.attacks === 0);
		for (const c of this.livingCompanions) {
			if (this.livingEnemies.length === 0) break;
			this.act(c);
			c.lastMove = c.nextMove;
			this.tick(c);
		}
		if (this.oath?.id === "vengeance" && this.oath.kills > 0) this.judgeOath(true);
		if (!this.player.statuses.keepInspiration) delete this.player.statuses.inspiration;
		this.checkOutcome();
		if (this.outcome !== "ongoing") return;
		for (const e of this.livingEnemies) {
			e.block = 0;
			for (const eff of this.intentOf(e).effects) {
				if (this.player.hp <= 0) break;
				this.resolve(eff, e, void 0);
			}
			e.lastMove = e.nextMove;
			this.tick(e);
		}
		if (this.oath?.id === "protection") this.judgeOath(!this.oath.hurt);
		else if (this.oath?.id === "vengeance") this.judgeOath(this.oath.kills > 0);
		this.checkOutcome();
		if (this.outcome === "ongoing") this.startPlayerTurn();
	}
	/** Keep an oath: gain its Radiance. Break it: lose half your Radiance (rounded down). */
	judgeOath(kept) {
		const o = this.oath;
		if (!o) return;
		this.oath = null;
		const def = OATHS[o.id];
		if (kept) {
			const gain = def.reward + (this.player.statuses.zeal ?? 0);
			this.player.statuses.radiance = this.radiance + gain;
			this.events.push({
				type: "act",
				target: HERO,
				name: "Oath kept!"
			});
			this.events.push({
				type: "status",
				target: HERO,
				status: "radiance",
				amount: gain
			});
		} else {
			const lose = Math.floor(this.radiance / 2);
			if (lose) this.player.statuses.radiance = this.radiance - lose;
			if (!this.radiance) delete this.player.statuses.radiance;
			this.events.push({
				type: "act",
				target: HERO,
				name: "Oath broken"
			});
		}
	}
	drawCards(n) {
		for (let i = 0; i < n; i++) {
			if (this.hand.length >= 10) return;
			if (this.drawPile.length === 0) {
				if (this.discard.length === 0) return;
				this.drawPile = shuffle(this.rng, this.discard);
				this.discard = [];
			}
			this.hand.push(this.drawPile.pop());
		}
	}
	makeEnemy(def, uid) {
		const hp = Math.round(randInt(this.rng, def.hp[0], def.hp[1]) * (1 + ENEMY_HP_PER_COMPANION * this.companions.length));
		return {
			side: `enemy:${uid}`,
			name: def.name,
			uid,
			def,
			hp,
			maxHp: hp,
			block: 0,
			statuses: this.companions.length ? { strength: 1 * this.companions.length } : {},
			nextMove: 0,
			lastMove: -1,
			aim: HERO
		};
	}
	gainRadiance(n) {
		if (n <= 0) return;
		this.player.statuses.radiance = this.radiance + n;
		this.events.push({
			type: "status",
			target: HERO,
			status: "radiance",
			amount: n
		});
	}
	/** Grit is capped so a long fight can't make it absurd. */
	gainGrit(n) {
		const st = this.player.statuses;
		const next = Math.min(10, (st.grit ?? 0) + n);
		if (next === (st.grit ?? 0)) return;
		this.events.push({
			type: "status",
			target: HERO,
			status: "grit",
			amount: next - (st.grit ?? 0)
		});
		st.grit = next;
	}
	/** An enemy attack landed on the hero: Grit, Battle Scars, and hitting back. */
	struck(attacker, dealt) {
		const st = this.player.statuses;
		if (this.earnsGrit) this.gainGrit(1);
		if (dealt > 0 && st.scars) {
			st.strength = (st.strength ?? 0) + st.scars;
			this.events.push({
				type: "status",
				target: HERO,
				status: "strength",
				amount: st.scars
			});
		}
		const back = (st.thorns ?? 0) + (st.retaliate ?? 0);
		if (back > 0) this.hit(attacker, back, this.player);
	}
	/** A boss below its threshold drops into its second phase: new moves, maybe more Strength. */
	checkPhase(e) {
		const p = e.def.phase2;
		if (!p || e.enraged || e.hp <= 0 || e.hp > e.maxHp * p.at) return;
		e.enraged = true;
		e.def = {
			...e.def,
			moves: p.moves
		};
		e.lastMove = -1;
		e.nextMove = 0;
		if (p.strength) e.statuses.strength = (e.statuses.strength ?? 0) + p.strength;
		this.events.push({
			type: "act",
			target: e.side,
			name: p.shout
		});
		if (p.strength) this.events.push({
			type: "status",
			target: e.side,
			status: "strength",
			amount: p.strength
		});
	}
	startPlayerTurn() {
		this.turn++;
		this.taunter = null;
		this.flanked.clear();
		const st = this.player.statuses;
		if (!st.fortify) this.player.block = 0;
		delete st.retaliate;
		if (st.plating) {
			this.player.block += st.plating;
			this.events.push({
				type: "block",
				target: HERO,
				amount: st.plating
			});
		}
		const banner = this.player.statuses.banner ?? 0;
		if (banner) this.player.statuses.inspiration = (this.player.statuses.inspiration ?? 0) + banner;
		this.player.energy = this.player.maxEnergy + (st.berserk ?? 0);
		if (st.berserk) {
			const lost = Math.min(2 * st.berserk, this.player.hp - 1);
			if (lost > 0) {
				this.player.hp -= lost;
				this.events.push({
					type: "hit",
					target: HERO,
					amount: lost,
					blocked: 0
				});
			}
		}
		for (const c of this.companions) c.block = 0;
		if (st.beacon) for (const c of this.livingCompanions) {
			const n = Math.min(st.beacon, c.maxHp - c.hp);
			if (n > 0) {
				c.hp += n;
				this.events.push({
					type: "heal",
					target: c.side,
					amount: n
				});
			}
		}
		for (const a of [this.player, ...this.companions]) delete a.statuses.ward;
		const aura = this.player.statuses.aura && this.radiance;
		if (aura) for (const c of this.livingCompanions) {
			c.block += aura;
			this.events.push({
				type: "block",
				target: c.side,
				amount: aura
			});
		}
		for (const c of this.livingCompanions) c.nextMove = (c.lastMove + 1) % c.def.moves.length;
		for (const e of this.livingEnemies) {
			e.nextMove = this.chooseMove(e);
			e.aim = this.pickAim(e);
		}
		this.drawCards(5);
	}
	/** Who an enemy's next move is aimed at: archers pick off the weakest companion, others mostly go for you. */
	pickAim(e) {
		const comps = this.livingCompanions;
		if (!comps.length) return HERO;
		if (e.def.moves[e.nextMove]?.aim === "companion") return [...comps].sort((a, b) => a.hp - b.hp)[0].side;
		return this.rng() < .3 ? comps[Math.floor(this.rng() * comps.length)].side : HERO;
	}
	chooseMove(e) {
		const n = e.def.moves.length;
		if (e.def.pattern === "cycle") return (e.lastMove + 1) % n;
		if (n === 1) return 0;
		let m;
		do
			m = Math.floor(this.rng() * n);
		while (m === e.lastMove);
		return m;
	}
	/** A companion performs its currently shown move. */
	act(c) {
		const move = this.intentOf(c);
		this.events.push({
			type: "act",
			target: c.side,
			name: move.name
		});
		const drill = this.player.statuses.drill;
		if (drill) {
			this.player.block += drill;
			this.events.push({
				type: "block",
				target: HERO,
				amount: drill
			});
		}
		for (const eff of move.effects) {
			if (this.livingEnemies.length === 0) return;
			this.resolve(eff, c, void 0);
		}
	}
	isEnemy(c) {
		return c.side.startsWith("enemy:");
	}
	targets(to, source, chosen) {
		if (this.isEnemy(source)) {
			if (to === "self") return [source];
			if (to === "allEnemies") return this.allies;
			return [this.attackTargetOf(source)];
		}
		const foes = this.livingEnemies;
		if (this.isCompanion(source) && (to === void 0 || to === "target" || to === "weakestEnemy" || to === "strongestEnemy")) {
			const marked = foes.filter((e) => e.statuses.marked).sort((a, b) => (b.statuses.marked ?? 0) - (a.statuses.marked ?? 0));
			if (marked.length) return [marked[0]];
		}
		const byHp = (list, dir) => list.length ? [list.reduce((a, b) => (b.hp - a.hp) * dir < 0 ? b : a)] : [];
		switch (to ?? "target") {
			case "self": return [source];
			case "target": return chosen ? [chosen] : byHp(foes, 1);
			case "allEnemies": return foes;
			case "weakestEnemy": return byHp(foes, 1);
			case "strongestEnemy": return byHp(foes, -1);
			case "hero": return [this.player];
			case "allAllies": return this.allies;
			case "companions": return this.livingCompanions;
			case "weakestCompanion": {
				const comps = this.livingCompanions;
				if (!comps.length) return [this.player];
				return [comps.reduce((x, y) => y.hp / y.maxHp < x.hp / x.maxHp ? y : x)];
			}
			case "weakestAlly": return [this.allies.reduce((x, y) => y.hp / y.maxHp < x.hp / x.maxHp ? y : x)];
		}
	}
	isCompanion(c) {
		return c.side.startsWith("ally:");
	}
	resolve(eff, source, chosen) {
		const holy = source === this.player && "radiant" in eff && eff.radiant ? this.radiance : 0;
		const boost = (this.isCompanion(source) ? this.inspiration + (this.player.statuses.veteran ?? 0) : 0) + holy;
		switch (eff.kind) {
			case "damage": {
				const victims = this.targets(eff.to, source, chosen);
				for (let i = 0; i < (eff.times ?? 1); i++) for (const v of victims) {
					if (v.hp <= 0) continue;
					let base = eff.amount + boost + (eff.flank && this.flanked.has(v.side) ? eff.flank : 0) + (eff.perGrit ? eff.perGrit * this.grit : 0) + (eff.fromBlock ? source.block : 0) + (eff.perInspiration ? eff.perInspiration * this.inspiration : 0) + (eff.ifMarked && v.statuses.marked ? eff.ifMarked : 0) + (eff.perRadiance && source === this.player ? eff.perRadiance * this.radiance : 0) + (this.isCompanion(source) ? v.statuses.marked ?? 0 : 0);
					if (eff.bloodied && source.hp * 2 <= source.maxHp) base *= 2;
					this.hit(v, attackDamage(source, v, base), source);
					if (eff.radianceOnKill && v.hp <= 0 && source === this.player) this.gainRadiance(eff.radianceOnKill);
				}
				break;
			}
			case "block": {
				const who = eff.ally ? [this.companion(eff.ally)].filter((c) => c && c.hp > 0) : eff.to ? this.targets(eff.to, source, chosen) : [source];
				const amount = (eff.perCompanion ? eff.amount * this.livingCompanions.length : eff.amount) + boost + (eff.perGrit ? eff.perGrit * this.grit : 0) + (eff.perLeadership ? eff.perLeadership * (this.player.statuses.banner ?? 0) : 0);
				if (amount <= 0) break;
				for (const r of who) {
					r.block += amount;
					if (source !== this.player) this.stats.allyHealBlock += amount;
					this.events.push({
						type: "block",
						target: r.side,
						amount
					});
				}
				break;
			}
			case "heal":
				for (const r of this.targets(eff.to, source, chosen)) {
					const amount = Math.min(eff.amount + boost, r.maxHp - r.hp);
					r.hp += amount;
					if (source !== this.player) this.stats.allyHealBlock += amount;
					this.events.push({
						type: "heal",
						target: r.side,
						amount
					});
				}
				break;
			case "status": {
				const recipients = eff.to === "self" ? [source] : this.targets(eff.to, source, chosen);
				for (const r of recipients) {
					r.statuses[eff.status] = (r.statuses[eff.status] ?? 0) + eff.amount;
					this.events.push({
						type: "status",
						target: r.side,
						status: eff.status,
						amount: eff.amount
					});
				}
				break;
			}
			case "summon": {
				const standing = this.livingEnemies;
				if (standing.length >= 3 || standing.filter((e) => e.def.id === eff.enemy).length >= eff.max) break;
				const def = ENEMIES[eff.enemy];
				if (!def) break;
				const e = this.makeEnemy(def, this.enemies.length);
				e.nextMove = this.chooseMove(e);
				e.aim = this.pickAim(e);
				this.enemies.push(e);
				this.events.push({
					type: "act",
					target: e.side,
					name: "Reinforcement!"
				});
				break;
			}
			case "radiance":
				this.gainRadiance(eff.amount);
				break;
			case "doubleRadiance":
				this.gainRadiance(this.radiance);
				break;
			case "grit":
				this.gainGrit(eff.amount);
				break;
			case "spendGrit":
				delete this.player.statuses.grit;
				break;
			case "doubleBlock":
				if (source.block > 0) {
					this.events.push({
						type: "block",
						target: source.side,
						amount: source.block
					});
					source.block *= 2;
				}
				break;
			case "aid":
				for (const e of this.livingEnemies) {
					if (eff.heal) {
						const amount = Math.min(eff.heal, e.maxHp - e.hp);
						if (amount > 0) {
							e.hp += amount;
							this.events.push({
								type: "heal",
								target: e.side,
								amount
							});
						}
					}
					if (eff.block) {
						e.block += eff.block;
						this.events.push({
							type: "block",
							target: e.side,
							amount: eff.block
						});
					}
				}
				break;
			case "rally":
				for (const e of this.livingEnemies) {
					if (e === source) continue;
					e.statuses.strength = (e.statuses.strength ?? 0) + eff.amount;
					this.events.push({
						type: "status",
						target: e.side,
						status: "strength",
						amount: eff.amount
					});
				}
				break;
			case "draw":
				if (source === this.player) this.drawCards(eff.amount);
				break;
			case "energy":
				if (source === this.player) this.player.energy += eff.amount;
				break;
			case "command": {
				const c = this.companion(eff.companion);
				for (let i = 0; i < eff.times && c && c.hp > 0; i++) this.act(c);
				break;
			}
			case "inspire": {
				const n = eff.amount + (eff.perLeadership ? eff.perLeadership * (this.player.statuses.banner ?? 0) : 0);
				this.player.statuses.inspiration = this.inspiration + n;
				this.events.push({
					type: "status",
					target: HERO,
					status: "inspiration",
					amount: n
				});
				break;
			}
			case "commandAll":
				for (let i = 0; i < eff.times; i++) for (const c of this.livingCompanions) {
					if (this.livingEnemies.length === 0) break;
					this.act(c);
				}
				if (eff.drain) delete this.player.statuses.inspiration;
				break;
			case "loseHp": {
				const lost = Math.min(eff.amount, this.player.hp - 1);
				if (lost > 0) {
					this.player.hp -= lost;
					if (this.oath) this.oath.hurt = true;
					this.events.push({
						type: "hit",
						target: HERO,
						amount: lost,
						blocked: 0
					});
					if (this.player.statuses.vow) this.gainRadiance(this.player.statuses.vow);
				}
				break;
			}
			case "oath":
				this.oath = {
					id: eff.oath,
					damage: 0,
					attacks: 0,
					hurt: false,
					kills: 0
				};
				this.events.push({
					type: "act",
					target: HERO,
					name: OATHS[eff.oath].name
				});
				break;
			case "revive": {
				const down = this.companions.find((m) => m.hp <= 0);
				if (down) {
					down.hp = Math.min(down.maxHp, eff.amount);
					down.nextMove = (down.lastMove + 1) % down.def.moves.length;
					this.events.push({
						type: "heal",
						target: down.side,
						amount: down.hp
					});
				}
				break;
			}
			case "taunt": {
				const side = eff.who === "self" ? source.side : this.companion(eff.who)?.side;
				if (side && this.alive(side)) {
					this.taunter = side;
					this.events.push({
						type: "taunt",
						target: side
					});
				}
				break;
			}
		}
	}
	hit(v, amount, source) {
		if (v.statuses.ward && !this.isEnemy(v)) {
			this.events.push({
				type: "hit",
				target: v.side,
				amount: 0,
				blocked: amount
			});
			return;
		}
		const blocked = Math.min(v.block, amount);
		v.block -= blocked;
		const dealt = Math.min(v.hp, amount - blocked);
		v.hp -= dealt;
		if (this.isEnemy(v)) this.stats[source === this.player ? "heroDamage" : "allyDamage"] += dealt;
		if (this.isEnemy(v) && this.isCompanion(source)) this.flanked.add(v.side);
		if (this.oath && this.isEnemy(v) && source === this.player) this.oath.damage += dealt;
		if (this.oath && !this.isEnemy(v) && dealt > 0) this.oath.hurt = true;
		else this.stats[v === this.player ? "damageTakenByHero" : "damageTakenByAllies"] += dealt;
		this.events.push({
			type: "hit",
			target: v.side,
			amount: amount - blocked,
			blocked
		});
		if (this.isEnemy(v)) this.checkPhase(v);
		if (v === this.player && this.isEnemy(source) && source.hp > 0) this.struck(source, dealt);
		if (v.hp === 0 && this.isEnemy(v) && v.def.rise && !v.risen) {
			const e = v;
			e.risen = true;
			e.hp = Math.max(1, Math.round(e.maxHp * e.def.rise.at));
			e.block = 0;
			e.statuses = {};
			this.events.push({
				type: "act",
				target: e.side,
				name: e.def.rise.shout
			});
			this.events.push({
				type: "heal",
				target: e.side,
				amount: e.hp
			});
			return;
		}
		if (v.hp === 0) {
			if (this.oath && this.isEnemy(v)) this.oath.kills++;
			this.events.push({
				type: "death",
				target: v.side
			});
			v.block = 0;
			v.statuses = {};
			if (this.taunter === v.side) this.taunter = null;
		}
	}
	tick(c) {
		for (const s of TICKING) if (c.statuses[s]) {
			c.statuses[s]--;
			if (c.statuses[s] === 0) delete c.statuses[s];
		}
	}
	checkOutcome() {
		if (this.player.hp <= 0) this.outcome = "lost";
		else if (this.livingEnemies.length === 0) this.outcome = "won";
	}
};
// src/game/cards.ts
var dmg = (amount, times) => ({
	kind: "damage",
	amount,
	times
});
var block = (amount) => ({
	kind: "block",
	amount
});
var CARDS = {
	strike: {
		id: "strike",
		name: "Strike",
		cost: 1,
		type: "attack",
		aspect: "might",
		targeted: true,
		rarity: "starter",
		effects: [dmg(6)]
	},
	guard: {
		id: "guard",
		name: "Guard",
		cost: 1,
		type: "skill",
		aspect: "finesse",
		targeted: false,
		rarity: "starter",
		effects: [block(5)]
	},
	shieldBash: {
		id: "shieldBash",
		name: "Shield Bash",
		cost: 2,
		type: "attack",
		aspect: "might",
		targeted: true,
		rarity: "starter",
		effects: [dmg(8), {
			kind: "status",
			status: "vulnerable",
			amount: 2,
			to: "target"
		}]
	},
	readTheField: {
		id: "readTheField",
		name: "Read the Field",
		cost: 1,
		type: "skill",
		aspect: "wits",
		targeted: false,
		rarity: "starter",
		effects: [block(3), {
			kind: "draw",
			amount: 1
		}]
	},
	rally: {
		id: "rally",
		name: "Rally",
		cost: 1,
		type: "skill",
		aspect: "presence",
		targeted: false,
		rarity: "starter",
		effects: [block(4), {
			kind: "draw",
			amount: 1
		}]
	},
	cleave: {
		id: "cleave",
		name: "Cleave",
		cost: 1,
		type: "attack",
		aspect: "might",
		targeted: false,
		rarity: "common",
		pool: "fighter",
		effects: [{
			kind: "damage",
			amount: 7,
			to: "allEnemies"
		}]
	},
	heavyBlow: {
		id: "heavyBlow",
		name: "Heavy Blow",
		cost: 2,
		type: "attack",
		aspect: "might",
		targeted: true,
		rarity: "common",
		pool: "fighter",
		effects: [dmg(15)]
	},
	twinStrike: {
		id: "twinStrike",
		name: "Twin Strike",
		cost: 1,
		type: "attack",
		aspect: "finesse",
		targeted: true,
		rarity: "common",
		pool: "neutral",
		effects: [dmg(4, 2)]
	},
	riposte: {
		id: "riposte",
		name: "Riposte",
		cost: 1,
		type: "attack",
		aspect: "finesse",
		targeted: true,
		rarity: "common",
		pool: "neutral",
		effects: [block(5), dmg(5)]
	},
	feint: {
		id: "feint",
		name: "Feint",
		cost: 0,
		type: "attack",
		aspect: "finesse",
		targeted: true,
		rarity: "common",
		pool: "neutral",
		effects: [dmg(3), {
			kind: "draw",
			amount: 1
		}]
	},
	sizeUp: {
		id: "sizeUp",
		name: "Size Up",
		cost: 0,
		type: "skill",
		aspect: "wits",
		targeted: true,
		rarity: "common",
		pool: "neutral",
		effects: [{
			kind: "status",
			status: "vulnerable",
			amount: 2,
			to: "target"
		}]
	},
	studyFoe: {
		id: "studyFoe",
		name: "Study Foe",
		cost: 1,
		type: "skill",
		aspect: "wits",
		targeted: false,
		rarity: "common",
		pool: "neutral",
		effects: [{
			kind: "draw",
			amount: 2
		}]
	},
	tactician: {
		id: "tactician",
		name: "Tactician",
		cost: 0,
		type: "skill",
		aspect: "wits",
		targeted: false,
		rarity: "uncommon",
		pool: "neutral",
		effects: [{
			kind: "energy",
			amount: 1
		}, {
			kind: "draw",
			amount: 1
		}]
	},
	taunt: {
		id: "taunt",
		name: "Taunt",
		cost: 1,
		type: "skill",
		aspect: "presence",
		targeted: false,
		rarity: "common",
		pool: "fighter",
		effects: [block(6), {
			kind: "status",
			status: "weak",
			amount: 1,
			to: "allEnemies"
		}]
	},
	secondWind: {
		id: "secondWind",
		name: "Second Wind",
		cost: 2,
		type: "skill",
		aspect: "presence",
		targeted: false,
		rarity: "common",
		pool: "fighter",
		effects: [block(12)]
	},
	warChant: {
		id: "warChant",
		name: "War Chant",
		cost: 1,
		type: "power",
		aspect: "presence",
		targeted: false,
		rarity: "uncommon",
		pool: "fighter",
		effects: [{
			kind: "status",
			status: "strength",
			amount: 2,
			to: "self"
		}]
	},
	intercept: {
		id: "intercept",
		name: "Intercept",
		cost: 1,
		type: "skill",
		aspect: "finesse",
		targeted: false,
		rarity: "common",
		pool: "fighter",
		effects: [block(7), {
			kind: "taunt",
			who: "self"
		}]
	},
	finishingBlow: {
		id: "finishingBlow",
		name: "Finishing Blow",
		cost: 2,
		type: "attack",
		aspect: "wits",
		targeted: true,
		rarity: "starter",
		effects: [{
			kind: "damage",
			amount: 7,
			perGrit: 3
		}, { kind: "spendGrit" }]
	},
	steelResolve: {
		id: "steelResolve",
		name: "Steel Resolve",
		cost: 1,
		type: "skill",
		aspect: "presence",
		targeted: false,
		rarity: "common",
		pool: "fighter",
		effects: [{
			kind: "block",
			amount: 4,
			perGrit: 2
		}, { kind: "spendGrit" }]
	},
	braceForImpact: {
		id: "braceForImpact",
		name: "Brace for Impact",
		cost: 1,
		type: "skill",
		aspect: "might",
		targeted: false,
		rarity: "common",
		pool: "fighter",
		effects: [block(6), {
			kind: "grit",
			amount: 1
		}]
	},
	gritYourTeeth: {
		id: "gritYourTeeth",
		name: "Grit Your Teeth",
		cost: 0,
		type: "skill",
		aspect: "might",
		targeted: false,
		rarity: "common",
		pool: "fighter",
		effects: [{
			kind: "loseHp",
			amount: 2
		}, {
			kind: "grit",
			amount: 2
		}]
	},
	bullRush: {
		id: "bullRush",
		name: "Bull Rush",
		cost: 1,
		type: "attack",
		aspect: "might",
		targeted: true,
		rarity: "common",
		pool: "fighter",
		effects: [dmg(8), {
			kind: "grit",
			amount: 1
		}]
	},
	unbowed: {
		id: "unbowed",
		name: "Unbowed",
		cost: 2,
		type: "attack",
		aspect: "might",
		targeted: false,
		rarity: "rare",
		pool: "fighter",
		effects: [
			{
				kind: "damage",
				amount: 4,
				perGrit: 2,
				to: "allEnemies"
			},
			{
				kind: "block",
				amount: 0,
				perGrit: 2
			},
			{ kind: "spendGrit" }
		]
	},
	shieldSlam: {
		id: "shieldSlam",
		name: "Shield Slam",
		cost: 1,
		type: "attack",
		aspect: "might",
		targeted: true,
		rarity: "common",
		pool: "fighter",
		effects: [{
			kind: "damage",
			amount: 0,
			fromBlock: true
		}]
	},
	bulwark: {
		id: "bulwark",
		name: "Bulwark",
		cost: 2,
		type: "skill",
		aspect: "finesse",
		targeted: false,
		rarity: "common",
		pool: "fighter",
		effects: [block(12), {
			kind: "grit",
			amount: 1
		}]
	},
	entrench: {
		id: "entrench",
		name: "Entrench",
		cost: 1,
		type: "skill",
		aspect: "wits",
		targeted: false,
		rarity: "uncommon",
		pool: "fighter",
		exhaust: true,
		effects: [{ kind: "doubleBlock" }]
	},
	stoneskin: {
		id: "stoneskin",
		name: "Stoneskin",
		cost: 1,
		type: "power",
		aspect: "might",
		targeted: false,
		rarity: "uncommon",
		pool: "fighter",
		effects: [{
			kind: "status",
			status: "plating",
			amount: 4,
			to: "self"
		}]
	},
	ironWall: {
		id: "ironWall",
		name: "Iron Wall",
		cost: 2,
		type: "power",
		aspect: "finesse",
		targeted: false,
		rarity: "rare",
		pool: "fighter",
		effects: [{
			kind: "status",
			status: "fortify",
			amount: 1,
			to: "self"
		}]
	},
	battleScars: {
		id: "battleScars",
		name: "Battle Scars",
		cost: 0,
		type: "power",
		aspect: "might",
		targeted: false,
		rarity: "uncommon",
		pool: "fighter",
		effects: [{
			kind: "status",
			status: "scars",
			amount: 1,
			to: "self"
		}]
	},
	recklessSwing: {
		id: "recklessSwing",
		name: "Reckless Swing",
		cost: 1,
		type: "attack",
		aspect: "might",
		targeted: true,
		rarity: "common",
		pool: "fighter",
		effects: [{
			kind: "loseHp",
			amount: 3
		}, dmg(15)]
	},
	bloodiedBlow: {
		id: "bloodiedBlow",
		name: "Bloodied Blow",
		cost: 1,
		type: "attack",
		aspect: "might",
		targeted: true,
		rarity: "common",
		pool: "fighter",
		effects: [{
			kind: "damage",
			amount: 8,
			bloodied: true
		}]
	},
	berserk: {
		id: "berserk",
		name: "Berserk",
		cost: 0,
		type: "power",
		aspect: "might",
		targeted: false,
		rarity: "rare",
		pool: "fighter",
		effects: [{
			kind: "status",
			status: "berserk",
			amount: 1,
			to: "self"
		}]
	},
	spikedShield: {
		id: "spikedShield",
		name: "Spiked Shield",
		cost: 1,
		type: "power",
		aspect: "finesse",
		targeted: false,
		rarity: "uncommon",
		pool: "fighter",
		effects: [{
			kind: "status",
			status: "thorns",
			amount: 2,
			to: "self"
		}]
	},
	counterStance: {
		id: "counterStance",
		name: "Counter Stance",
		cost: 1,
		type: "skill",
		aspect: "finesse",
		targeted: false,
		rarity: "common",
		pool: "fighter",
		effects: [block(6), {
			kind: "status",
			status: "retaliate",
			amount: 4,
			to: "self"
		}]
	},
	standGuard: {
		id: "standGuard",
		name: "Stand Guard",
		cost: 1,
		type: "skill",
		aspect: "presence",
		targeted: false,
		rarity: "common",
		pool: "fighter",
		effects: [{
			kind: "block",
			amount: 3,
			to: "allAllies"
		}, {
			kind: "taunt",
			who: "self"
		}]
	},
	shoulderToShoulder: {
		id: "shoulderToShoulder",
		name: "Shoulder to Shoulder",
		cost: 1,
		type: "skill",
		aspect: "presence",
		targeted: false,
		rarity: "common",
		pool: "fighter",
		effects: [{
			kind: "block",
			amount: 7,
			to: "weakestCompanion"
		}, block(5)]
	},
	lastBastion: {
		id: "lastBastion",
		name: "Last Bastion",
		cost: 2,
		type: "skill",
		aspect: "presence",
		targeted: false,
		rarity: "rare",
		pool: "fighter",
		exhaust: true,
		effects: [
			{
				kind: "block",
				amount: 10,
				to: "allAllies"
			},
			{
				kind: "taunt",
				who: "self"
			},
			{
				kind: "status",
				status: "retaliate",
				amount: 8,
				to: "self"
			}
		]
	},
	battleCry: {
		id: "battleCry",
		name: "Battle Cry",
		cost: 1,
		type: "skill",
		aspect: "wits",
		targeted: false,
		rarity: "starter",
		effects: [{
			kind: "inspire",
			amount: 3
		}, {
			kind: "draw",
			amount: 1
		}]
	},
	forward: {
		id: "forward",
		name: "Forward!",
		cost: 1,
		type: "skill",
		aspect: "wits",
		targeted: false,
		rarity: "starter",
		effects: [{
			kind: "commandAll",
			times: 1
		}]
	},
	leadByExample: {
		id: "leadByExample",
		name: "Lead by Example",
		cost: 1,
		type: "attack",
		aspect: "might",
		targeted: true,
		rarity: "starter",
		effects: [dmg(6), {
			kind: "inspire",
			amount: 1
		}]
	},
	coordinatedAssault: {
		id: "coordinatedAssault",
		name: "Coordinated Assault",
		cost: 1,
		type: "skill",
		aspect: "wits",
		targeted: false,
		rarity: "uncommon",
		pool: "warlord",
		effects: [{
			kind: "commandAll",
			times: 1,
			drain: true
		}]
	},
	shieldFormation: {
		id: "shieldFormation",
		name: "Shield Formation",
		cost: 1,
		type: "skill",
		aspect: "presence",
		targeted: false,
		rarity: "common",
		pool: "warlord",
		effects: [{
			kind: "block",
			amount: 3,
			to: "allAllies",
			perCompanion: true
		}]
	},
	fearless: {
		id: "fearless",
		name: "Fearless",
		cost: 2,
		type: "power",
		aspect: "presence",
		targeted: false,
		rarity: "uncommon",
		pool: "warlord",
		effects: [{
			kind: "status",
			status: "strength",
			amount: 1,
			to: "companions"
		}]
	},
	flankingStrike: {
		id: "flankingStrike",
		name: "Flanking Strike",
		cost: 1,
		type: "attack",
		aspect: "finesse",
		targeted: true,
		rarity: "common",
		pool: "warlord",
		effects: [{
			kind: "damage",
			amount: 6,
			flank: 6
		}]
	},
	rallyingBanner: {
		id: "rallyingBanner",
		name: "Rallying Banner",
		cost: 1,
		type: "power",
		aspect: "presence",
		targeted: false,
		rarity: "uncommon",
		pool: "warlord",
		effects: [{
			kind: "status",
			status: "banner",
			amount: 1,
			to: "self"
		}]
	},
	riseUp: {
		id: "riseUp",
		name: "Rise Up!",
		cost: 1,
		type: "skill",
		aspect: "presence",
		targeted: false,
		rarity: "common",
		pool: "warlord",
		exhaust: true,
		effects: [{
			kind: "revive",
			amount: 8
		}]
	},
	rousingSpeech: {
		id: "rousingSpeech",
		name: "Rousing Speech",
		cost: 1,
		type: "skill",
		aspect: "presence",
		targeted: false,
		rarity: "common",
		pool: "warlord",
		effects: [{
			kind: "inspire",
			amount: 2
		}, block(4)]
	},
	pressTheAttack: {
		id: "pressTheAttack",
		name: "Press the Attack",
		cost: 1,
		type: "attack",
		aspect: "might",
		targeted: true,
		rarity: "common",
		pool: "warlord",
		effects: [dmg(7), {
			kind: "inspire",
			amount: 1
		}]
	},
	marshal: {
		id: "marshal",
		name: "Marshal",
		cost: 0,
		type: "skill",
		aspect: "wits",
		targeted: false,
		rarity: "uncommon",
		pool: "warlord",
		effects: [{
			kind: "inspire",
			amount: 1
		}, {
			kind: "draw",
			amount: 1
		}]
	},
	standardBearer: {
		id: "standardBearer",
		name: "Standard Bearer",
		cost: 2,
		type: "skill",
		aspect: "might",
		targeted: false,
		rarity: "common",
		pool: "warlord",
		effects: [block(8), {
			kind: "inspire",
			amount: 2
		}]
	},
	doubleTime: {
		id: "doubleTime",
		name: "Double Time",
		cost: 2,
		type: "skill",
		aspect: "wits",
		targeted: false,
		rarity: "uncommon",
		pool: "warlord",
		effects: [{
			kind: "commandAll",
			times: 2
		}]
	},
	onMyMark: {
		id: "onMyMark",
		name: "On My Signal",
		cost: 1,
		type: "skill",
		aspect: "wits",
		targeted: false,
		rarity: "common",
		pool: "warlord",
		effects: [{
			kind: "inspire",
			amount: 3
		}, {
			kind: "commandAll",
			times: 1,
			drain: true
		}]
	},
	drillSergeant: {
		id: "drillSergeant",
		name: "Drill Sergeant",
		cost: 1,
		type: "power",
		aspect: "might",
		targeted: false,
		rarity: "uncommon",
		pool: "warlord",
		effects: [{
			kind: "status",
			status: "drill",
			amount: 3,
			to: "self"
		}]
	},
	fieldPromotion: {
		id: "fieldPromotion",
		name: "Field Promotion",
		cost: 1,
		type: "skill",
		aspect: "presence",
		targeted: false,
		rarity: "uncommon",
		pool: "warlord",
		exhaust: true,
		effects: [{
			kind: "heal",
			amount: 8,
			to: "companions"
		}, {
			kind: "status",
			status: "strength",
			amount: 1,
			to: "companions"
		}]
	},
	eliteGuard: {
		id: "eliteGuard",
		name: "Elite Guard",
		cost: 2,
		type: "power",
		aspect: "presence",
		targeted: false,
		rarity: "rare",
		pool: "warlord",
		effects: [{
			kind: "status",
			status: "veteran",
			amount: 2,
			to: "self"
		}]
	},
	holdTheColors: {
		id: "holdTheColors",
		name: "Hold the Colors",
		cost: 1,
		type: "skill",
		aspect: "might",
		targeted: false,
		rarity: "common",
		pool: "warlord",
		effects: [{
			kind: "block",
			amount: 5,
			perLeadership: 3
		}]
	},
	rallyStrike: {
		id: "rallyStrike",
		name: "Rally Strike",
		cost: 1,
		type: "attack",
		aspect: "might",
		targeted: true,
		rarity: "common",
		pool: "warlord",
		effects: [{
			kind: "damage",
			amount: 5,
			perInspiration: 3
		}]
	},
	battleHymn: {
		id: "battleHymn",
		name: "Battle Hymn",
		cost: 1,
		type: "skill",
		aspect: "presence",
		targeted: false,
		rarity: "uncommon",
		pool: "warlord",
		effects: [{
			kind: "inspire",
			amount: 1,
			perLeadership: 2
		}, {
			kind: "draw",
			amount: 1
		}]
	},
	leadTheCharge: {
		id: "leadTheCharge",
		name: "Lead the Charge",
		cost: 2,
		type: "attack",
		aspect: "might",
		targeted: true,
		rarity: "uncommon",
		pool: "warlord",
		effects: [dmg(10), {
			kind: "status",
			status: "banner",
			amount: 1,
			to: "self"
		}]
	},
	griffinBanner: {
		id: "griffinBanner",
		name: "Griffin Banner",
		cost: 2,
		type: "power",
		aspect: "presence",
		targeted: false,
		rarity: "rare",
		pool: "warlord",
		effects: [{
			kind: "status",
			status: "keepInspiration",
			amount: 1,
			to: "self"
		}]
	},
	markTarget: {
		id: "markTarget",
		name: "Mark Target",
		cost: 1,
		type: "skill",
		aspect: "wits",
		targeted: true,
		rarity: "common",
		pool: "warlord",
		effects: [{
			kind: "status",
			status: "marked",
			amount: 3,
			to: "target"
		}, {
			kind: "draw",
			amount: 1
		}]
	},
	spotter: {
		id: "spotter",
		name: "Spotter",
		cost: 0,
		type: "skill",
		aspect: "finesse",
		targeted: true,
		rarity: "common",
		pool: "warlord",
		effects: [{
			kind: "status",
			status: "marked",
			amount: 1,
			to: "target"
		}, {
			kind: "status",
			status: "vulnerable",
			amount: 1,
			to: "target"
		}]
	},
	exploitWeakness: {
		id: "exploitWeakness",
		name: "Exploit Weakness",
		cost: 1,
		type: "attack",
		aspect: "finesse",
		targeted: true,
		rarity: "common",
		pool: "warlord",
		effects: [{
			kind: "damage",
			amount: 6,
			ifMarked: 6
		}]
	},
	pincer: {
		id: "pincer",
		name: "Pincer Movement",
		cost: 2,
		type: "attack",
		aspect: "wits",
		targeted: true,
		rarity: "uncommon",
		pool: "warlord",
		effects: [
			{
				kind: "status",
				status: "marked",
				amount: 2,
				to: "target"
			},
			dmg(6),
			{
				kind: "commandAll",
				times: 1
			}
		]
	},
	killOrder: {
		id: "killOrder",
		name: "Kill Order",
		cost: 2,
		type: "skill",
		aspect: "wits",
		targeted: true,
		rarity: "rare",
		pool: "warlord",
		effects: [{
			kind: "status",
			status: "marked",
			amount: 5,
			to: "target"
		}, {
			kind: "commandAll",
			times: 1
		}]
	},
	smite: {
		id: "smite",
		name: "Smite",
		cost: 1,
		type: "attack",
		aspect: "might",
		targeted: true,
		rarity: "starter",
		effects: [{
			kind: "damage",
			amount: 8,
			radiant: true
		}]
	},
	layOnHands: {
		id: "layOnHands",
		name: "Lay on Hands",
		cost: 1,
		type: "skill",
		aspect: "presence",
		targeted: false,
		rarity: "starter",
		effects: [{
			kind: "loseHp",
			amount: 3
		}, {
			kind: "heal",
			amount: 8,
			to: "weakestCompanion",
			radiant: true
		}]
	},
	shieldOfFaith: {
		id: "shieldOfFaith",
		name: "Shield of Faith",
		cost: 1,
		type: "skill",
		aspect: "presence",
		targeted: false,
		rarity: "starter",
		effects: [{
			kind: "block",
			amount: 6,
			radiant: true
		}]
	},
	oathOfValor: {
		id: "oathOfValor",
		name: "Oath of Valor",
		cost: 0,
		type: "skill",
		aspect: "presence",
		targeted: false,
		rarity: "starter",
		effects: [{
			kind: "oath",
			oath: "valor"
		}]
	},
	oathOfMercy: {
		id: "oathOfMercy",
		name: "Oath of Mercy",
		cost: 0,
		type: "skill",
		aspect: "presence",
		targeted: false,
		rarity: "starter",
		effects: [{
			kind: "heal",
			amount: 3,
			to: "allAllies"
		}, {
			kind: "oath",
			oath: "mercy"
		}]
	},
	oathOfProtection: {
		id: "oathOfProtection",
		name: "Oath of Protection",
		cost: 0,
		type: "skill",
		aspect: "presence",
		targeted: false,
		rarity: "common",
		pool: "paladin",
		effects: [{
			kind: "oath",
			oath: "protection"
		}]
	},
	oathOfVengeance: {
		id: "oathOfVengeance",
		name: "Oath of Vengeance",
		cost: 0,
		type: "skill",
		aspect: "might",
		targeted: false,
		rarity: "uncommon",
		pool: "paladin",
		effects: [{
			kind: "draw",
			amount: 1
		}, {
			kind: "oath",
			oath: "vengeance"
		}]
	},
	holyStrike: {
		id: "holyStrike",
		name: "Holy Strike",
		cost: 2,
		type: "attack",
		aspect: "might",
		targeted: true,
		rarity: "common",
		pool: "paladin",
		effects: [{
			kind: "damage",
			amount: 13,
			radiant: true
		}]
	},
	consecrate: {
		id: "consecrate",
		name: "Consecrate",
		cost: 2,
		type: "attack",
		aspect: "presence",
		targeted: false,
		rarity: "uncommon",
		pool: "paladin",
		effects: [{
			kind: "damage",
			amount: 5,
			to: "allEnemies",
			radiant: true
		}, {
			kind: "heal",
			amount: 2,
			to: "allAllies"
		}]
	},
	divineShield: {
		id: "divineShield",
		name: "Divine Shield",
		cost: 1,
		type: "skill",
		aspect: "presence",
		targeted: false,
		rarity: "common",
		pool: "paladin",
		effects: [{
			kind: "status",
			status: "ward",
			amount: 1,
			to: "weakestCompanion"
		}]
	},
	auraOfCourage: {
		id: "auraOfCourage",
		name: "Aura of Courage",
		cost: 1,
		type: "power",
		aspect: "presence",
		targeted: false,
		rarity: "uncommon",
		pool: "paladin",
		effects: [{
			kind: "status",
			status: "aura",
			amount: 1,
			to: "self"
		}]
	},
	martyr: {
		id: "martyr",
		name: "Martyr",
		cost: 1,
		type: "skill",
		aspect: "might",
		targeted: false,
		rarity: "common",
		pool: "paladin",
		effects: [{
			kind: "block",
			amount: 5,
			radiant: true
		}, {
			kind: "taunt",
			who: "self"
		}]
	},
	resurrection: {
		id: "resurrection",
		name: "Resurrection",
		cost: 2,
		type: "skill",
		aspect: "presence",
		targeted: false,
		rarity: "uncommon",
		pool: "paladin",
		exhaust: true,
		effects: [{
			kind: "revive",
			amount: 99
		}]
	},
	prayerOfHealing: {
		id: "prayerOfHealing",
		name: "Prayer of Healing",
		cost: 1,
		type: "skill",
		aspect: "presence",
		targeted: false,
		rarity: "common",
		pool: "paladin",
		effects: [{
			kind: "loseHp",
			amount: 4
		}, {
			kind: "heal",
			amount: 4,
			to: "companions",
			radiant: true
		}]
	},
	blessedBlade: {
		id: "blessedBlade",
		name: "Blessed Blade",
		cost: 0,
		type: "attack",
		aspect: "might",
		targeted: true,
		rarity: "common",
		pool: "paladin",
		effects: [{
			kind: "damage",
			amount: 4,
			radiant: true
		}]
	},
	searingLight: {
		id: "searingLight",
		name: "Searing Light",
		cost: 1,
		type: "attack",
		aspect: "presence",
		targeted: true,
		rarity: "common",
		pool: "paladin",
		effects: [{
			kind: "damage",
			amount: 7,
			radiant: true
		}, {
			kind: "status",
			status: "weak",
			amount: 1,
			to: "target"
		}]
	},
	hammerOfDawn: {
		id: "hammerOfDawn",
		name: "Hammer of Dawn",
		cost: 1,
		type: "attack",
		aspect: "might",
		targeted: true,
		rarity: "common",
		pool: "paladin",
		effects: [{
			kind: "damage",
			amount: 9,
			radiant: true,
			radianceOnKill: 2
		}]
	},
	judgment: {
		id: "judgment",
		name: "Judgment",
		cost: 2,
		type: "attack",
		aspect: "might",
		targeted: true,
		rarity: "uncommon",
		pool: "paladin",
		effects: [{
			kind: "damage",
			amount: 7,
			perRadiance: 3
		}]
	},
	zeal: {
		id: "zeal",
		name: "Zeal",
		cost: 1,
		type: "power",
		aspect: "presence",
		targeted: false,
		rarity: "uncommon",
		pool: "paladin",
		effects: [{
			kind: "status",
			status: "zeal",
			amount: 1,
			to: "self"
		}]
	},
	dawnbringer: {
		id: "dawnbringer",
		name: "Dawnbringer",
		cost: 1,
		type: "skill",
		aspect: "presence",
		targeted: false,
		rarity: "rare",
		pool: "paladin",
		exhaust: true,
		effects: [{ kind: "doubleRadiance" }, {
			kind: "draw",
			amount: 1
		}]
	},
	bless: {
		id: "bless",
		name: "Bless",
		cost: 1,
		type: "skill",
		aspect: "presence",
		targeted: false,
		rarity: "common",
		pool: "paladin",
		effects: [{
			kind: "block",
			amount: 6,
			to: "allAllies",
			radiant: true
		}]
	},
	healingLight: {
		id: "healingLight",
		name: "Healing Light",
		cost: 1,
		type: "skill",
		aspect: "presence",
		targeted: false,
		rarity: "common",
		pool: "paladin",
		effects: [{
			kind: "heal",
			amount: 6,
			to: "weakestAlly",
			radiant: true
		}, {
			kind: "draw",
			amount: 1
		}]
	},
	circleOfProtection: {
		id: "circleOfProtection",
		name: "Circle of Protection",
		cost: 1,
		type: "skill",
		aspect: "presence",
		targeted: false,
		rarity: "uncommon",
		pool: "paladin",
		effects: [{
			kind: "status",
			status: "ward",
			amount: 1,
			to: "companions"
		}, block(6)]
	},
	beaconOfHope: {
		id: "beaconOfHope",
		name: "Beacon of Hope",
		cost: 1,
		type: "power",
		aspect: "presence",
		targeted: false,
		rarity: "uncommon",
		pool: "paladin",
		effects: [{
			kind: "status",
			status: "beacon",
			amount: 3,
			to: "self"
		}]
	},
	divineIntervention: {
		id: "divineIntervention",
		name: "Divine Intervention",
		cost: 2,
		type: "skill",
		aspect: "presence",
		targeted: false,
		rarity: "rare",
		pool: "paladin",
		exhaust: true,
		effects: [{
			kind: "heal",
			amount: 15,
			to: "allAllies",
			radiant: true
		}, {
			kind: "status",
			status: "ward",
			amount: 1,
			to: "companions"
		}]
	},
	sacrifice: {
		id: "sacrifice",
		name: "Sacrifice",
		cost: 0,
		type: "skill",
		aspect: "might",
		targeted: false,
		rarity: "common",
		pool: "paladin",
		effects: [{
			kind: "loseHp",
			amount: 3
		}, {
			kind: "radiance",
			amount: 2
		}]
	},
	penance: {
		id: "penance",
		name: "Penance",
		cost: 1,
		type: "attack",
		aspect: "might",
		targeted: true,
		rarity: "common",
		pool: "paladin",
		effects: [{
			kind: "loseHp",
			amount: 3
		}, {
			kind: "damage",
			amount: 14,
			radiant: true
		}]
	},
	lifebond: {
		id: "lifebond",
		name: "Lifebond",
		cost: 1,
		type: "skill",
		aspect: "presence",
		targeted: false,
		rarity: "uncommon",
		pool: "paladin",
		effects: [
			{
				kind: "loseHp",
				amount: 4
			},
			{
				kind: "heal",
				amount: 6,
				to: "companions",
				radiant: true
			},
			{
				kind: "block",
				amount: 6,
				to: "allAllies"
			}
		]
	},
	crimsonVow: {
		id: "crimsonVow",
		name: "Crimson Vow",
		cost: 1,
		type: "power",
		aspect: "might",
		targeted: false,
		rarity: "uncommon",
		pool: "paladin",
		effects: [{
			kind: "status",
			status: "vow",
			amount: 1,
			to: "self"
		}]
	},
	martyrdom: {
		id: "martyrdom",
		name: "Martyrdom",
		cost: 1,
		type: "skill",
		aspect: "might",
		targeted: false,
		rarity: "rare",
		pool: "paladin",
		exhaust: true,
		effects: [
			{
				kind: "loseHp",
				amount: 8
			},
			{
				kind: "radiance",
				amount: 4
			},
			{
				kind: "draw",
				amount: 2
			}
		]
	},
	dread: {
		id: "dread",
		name: "Dread",
		cost: 0,
		type: "skill",
		aspect: "wits",
		targeted: false,
		rarity: "curse",
		unplayable: true,
		effects: []
	},
	volley: {
		id: "volley",
		name: "Volley!",
		cost: 1,
		type: "skill",
		aspect: "finesse",
		targeted: false,
		rarity: "order",
		effects: [{
			kind: "command",
			companion: "archer",
			name: "Wren",
			times: 2
		}]
	},
	coveringFire: {
		id: "coveringFire",
		name: "Covering Fire",
		cost: 1,
		type: "skill",
		aspect: "finesse",
		targeted: false,
		rarity: "order",
		effects: [block(5), {
			kind: "command",
			companion: "archer",
			name: "Wren",
			times: 1
		}]
	},
	sanctuary: {
		id: "sanctuary",
		name: "Sanctuary",
		cost: 1,
		type: "skill",
		aspect: "presence",
		targeted: false,
		rarity: "order",
		effects: [{
			kind: "block",
			amount: 5,
			to: "allAllies"
		}]
	},
	prayer: {
		id: "prayer",
		name: "Prayer",
		cost: 0,
		type: "skill",
		aspect: "presence",
		targeted: false,
		rarity: "order",
		effects: [{
			kind: "command",
			companion: "cleric",
			name: "Aldo",
			times: 1
		}]
	},
	holdTheLine: {
		id: "holdTheLine",
		name: "Hold the Line!",
		cost: 1,
		type: "skill",
		aspect: "might",
		targeted: false,
		rarity: "order",
		effects: [{
			kind: "block",
			amount: 8,
			ally: "merc",
			name: "Korga"
		}, {
			kind: "taunt",
			who: "merc",
			name: "Korga"
		}]
	},
	charge: {
		id: "charge",
		name: "Charge!",
		cost: 1,
		type: "skill",
		aspect: "might",
		targeted: false,
		rarity: "order",
		effects: [{
			kind: "command",
			companion: "merc",
			name: "Korga",
			times: 2
		}]
	}
};
var FIGHTER_STARTER = [
	"strike",
	"strike",
	"strike",
	"strike",
	"guard",
	"guard",
	"guard",
	"shieldBash",
	"rally",
	"finishingBlow"
];
var WARLORD_STARTER = [
	"strike",
	"strike",
	"strike",
	"strike",
	"guard",
	"guard",
	"guard",
	"battleCry",
	"forward",
	"leadByExample"
];
var PALADIN_STARTER = [
	"strike",
	"strike",
	"strike",
	"guard",
	"guard",
	"smite",
	"layOnHands",
	"shieldOfFaith",
	"oathOfValor",
	"oathOfMercy"
];
/** Cards a class can be offered after fights: its own pool plus the neutral cards. */
function rewardPool(cls) {
	return Object.keys(CARDS).filter((id) => {
		const c = CARDS[id];
		return (c.rarity === "common" || c.rarity === "uncommon") && (c.pool === cls || c.pool === "neutral");
	});
}
/** A class's rare cards: offered now and then in place of a normal reward. */
function rarePool(cls) {
	return Object.keys(CARDS).filter((id) => {
		const c = CARDS[id];
		return c.rarity === "rare" && (c.pool === cls || c.pool === "neutral");
	});
}
var FIGHTER_REWARDS = rewardPool("fighter");
var WARLORD_REWARDS = rewardPool("warlord");
var PALADIN_REWARDS = rewardPool("paladin");
var STATUS_NAMES = {
	vulnerable: "Vulnerable",
	weak: "Weak",
	strength: "Strength",
	inspiration: "Inspiration",
	banner: "Leadership",
	radiance: "Radiance",
	ward: "Ward",
	aura: "Aura",
	grit: "Grit",
	fortify: "Iron Wall",
	plating: "Stoneskin",
	scars: "Battle Scars",
	berserk: "Berserk",
	thorns: "Spikes",
	retaliate: "Counter",
	drill: "Drill",
	veteran: "Veterans",
	keepInspiration: "Griffin Banner",
	marked: "Mark",
	zeal: "Zeal",
	beacon: "Beacon",
	vow: "Crimson Vow"
};
var WHO = {
	allEnemies: " to ALL enemies",
	weakestEnemy: " to the weakest enemy",
	strongestEnemy: " to the strongest enemy",
	hero: " to the hero",
	allAllies: " to the whole party",
	companions: " to every companion",
	weakestCompanion: " to the most wounded companion",
	weakestAlly: " to the most wounded ally"
};
/** Human-readable rules text, generated from effects so it can never drift from behaviour. */
function describeEffects(effects) {
	return effects.map((e) => {
		switch (e.kind) {
			case "damage": {
				const times = e.times && e.times > 1 ? ` ${e.times} times` : "";
				const flank = e.flank ? ` Deal ${e.amount + e.flank} instead if a companion hit it this turn.` : "";
				const holy = e.radiant ? " + Radiance" : "";
				const extra = (e.perGrit ? ` + ${e.perGrit} per Grit` : "") + (e.fromBlock ? "" : "");
				const who = WHO[e.to ?? "target"] ?? "";
				if (e.fromBlock) return `Deal damage equal to your Block${who}.`;
				const blood = (e.bloodied ? " Double if you are at half HP or less." : "") + (e.ifMarked ? ` +${e.ifMarked} if it is Marked.` : "");
				if (e.perInspiration) return `Deal ${e.amount} + ${e.perInspiration} per Inspiration damage${who}.`;
				if (e.perRadiance) return `Deal ${e.amount} + ${e.perRadiance} per Radiance damage${who}.`;
				if (e.radianceOnKill) return `Deal ${e.amount}${holy} damage${who}. If it kills, gain ${e.radianceOnKill} Radiance.`;
				return `Deal ${e.amount}${holy}${extra} damage${times}${who}.${flank}${blood}`;
			}
			case "block":
				if (e.ally) return `${e.name} gains ${e.amount} Block.`;
				if (e.perCompanion) return `Your whole party gains ${e.amount} Block per companion.`;
				if (e.to === "allAllies") return `Your whole party gains ${e.amount}${e.radiant ? " + Radiance" : ""} Block.`;
				if (e.to === "companions") return `Every companion gains ${e.amount} Block.`;
				if (e.to === "hero") return `The hero gains ${e.amount} Block.`;
				if (e.perGrit && !e.amount) return `Gain ${e.perGrit} Block per Grit.`;
				if (e.perLeadership) return `Gain ${e.amount} + ${e.perLeadership} per Leadership Block.`;
				if (e.to === "weakestCompanion") return `The most wounded companion gains ${e.amount} Block.`;
				return `Gain ${e.amount}${e.radiant ? " + Radiance" : ""}${e.perGrit ? ` + ${e.perGrit} per Grit` : ""} Block.`;
			case "grit": return `Gain ${e.amount} Grit.`;
			case "radiance": return `Gain ${e.amount} Radiance.`;
			case "doubleRadiance": return "Double your Radiance.";
			case "spendGrit": return "Spend all your Grit.";
			case "doubleBlock": return "Double your Block.";
			case "heal": return `Heal ${e.amount}${e.radiant ? " + Radiance" : ""}${WHO[e.to] ?? ""}.`;
			case "loseHp": return `Lose ${e.amount} HP.`;
			case "oath": {
				const o = OATHS[e.oath];
				return `Oath: ${o.text.replace("12", String(12))}. Keep it: +${o.reward} Radiance.`;
			}
			case "draw": return `Draw ${e.amount} card${e.amount > 1 ? "s" : ""}.`;
			case "energy": return `Gain ${e.amount} energy.`;
			case "command": return e.times > 1 ? `${e.name} acts ${e.times} times now.` : `${e.name} acts now.`;
			case "taunt": return e.who === "self" ? "Enemies attack you." : `Enemies attack ${e.name} this turn.`;
			case "inspire":
				if (e.perLeadership) return `Gain ${e.amount ? `${e.amount} + ` : ""}${e.perLeadership} Inspiration per Leadership.`;
				return `Gain ${e.amount} Inspiration.`;
			case "commandAll":
				if (e.times > 1) return `Every companion acts ${e.times === 2 ? "twice" : `${e.times} times`} now.`;
				return e.drain ? "Every companion acts now. Then lose all Inspiration." : "Every companion acts now.";
			case "revive": return e.amount >= 99 ? "Revive a downed companion at full HP." : `Revive a downed companion with ${e.amount} HP.`;
			case "status": {
				if (e.status === "banner") return `Gain ${e.amount} more Inspiration at the start of each turn.`;
				if (e.status === "ward") return e.to === "companions" ? "Your companions can’t lose HP this round." : "The most wounded companion can’t lose HP this round.";
				if (e.status === "zeal") return `Kept oaths give ${e.amount} more Radiance.`;
				if (e.status === "beacon") return `At the start of each turn, heal every companion ${e.amount}.`;
				if (e.status === "vow") return `Whenever you pay HP, gain ${e.amount} Radiance.`;
				if (e.status === "aura") return "Each turn, every companion gains Block equal to your Radiance.";
				if (e.status === "drill") return `Whenever a companion acts, gain ${e.amount} Block.`;
				if (e.status === "veteran") return `Every companion action gets +${e.amount}, on top of Inspiration.`;
				if (e.status === "keepInspiration") return "Inspiration no longer resets when your turn ends.";
				if (e.status === "marked") return `Mark ${e.amount}: companions attack it first and deal +${e.amount} to it.`;
				if (e.status === "fortify") return "Your Block no longer wears off at the start of your turn.";
				if (e.status === "plating") return `Gain ${e.amount} Block at the start of each turn.`;
				if (e.status === "scars") return `Whenever an attack hurts you, gain ${e.amount} Strength.`;
				if (e.status === "berserk") return "Gain 1 extra energy each turn. Lose 2 HP each turn.";
				if (e.status === "thorns") return `Hit back for ${e.amount} whenever an enemy attacks you.`;
				if (e.status === "retaliate") return `Hit back ${e.amount} when attacked this round.`;
				if (e.status === "strength" && e.to === "companions") return `Every companion gains ${e.amount} Strength.`;
				const name = STATUS_NAMES[e.status];
				if (e.to === "self") return `Gain ${e.amount} ${name}.`;
				if (e.to === "target") return `Apply ${e.amount} ${name}.`;
				return `Apply ${e.amount} ${name}${WHO[e.to] ?? ""}.`;
			}
		}
	}).join(" ");
}
function describeCard(card) {
	if (card.rarity === "curse") return "Curse. Unplayable. Counts -1 in skill checks.";
	const text = describeEffects(card.effects);
	if (card.type === "power") return `${text} (Lasts all fight.)`;
	if (card.exhaust) return `${text} Once per fight.`;
	return text;
}
var TYPE_LABEL = {
	attack: "Attack",
	skill: "Skill",
	power: "Power"
};
/** Which ink panel illustrates each card. */
var ART$1 = {
	strike: "strike",
	cleave: "strike",
	heavyBlow: "strike",
	twinStrike: "strike",
	riposte: "strike",
	feint: "strike",
	shieldBash: "bash",
	guard: "guard",
	intercept: "guard",
	sanctuary: "guard",
	holdTheLine: "guard",
	readTheField: "read",
	sizeUp: "read",
	studyFoe: "read",
	tactician: "read",
	rally: "banner",
	taunt: "banner",
	warChant: "banner",
	charge: "banner",
	secondWind: "heal",
	prayer: "heal",
	volley: "volley",
	coveringFire: "volley",
	dread: "curse",
	smite: "strike",
	holyStrike: "bash",
	consecrate: "banner",
	layOnHands: "heal",
	prayerOfHealing: "heal",
	resurrection: "heal",
	shieldOfFaith: "guard",
	divineShield: "guard",
	martyr: "guard",
	auraOfCourage: "banner",
	oathOfValor: "oath",
	oathOfMercy: "oath",
	oathOfProtection: "oath",
	oathOfVengeance: "oath",
	battleCry: "banner",
	forward: "banner",
	leadByExample: "strike",
	coordinatedAssault: "volley",
	shieldFormation: "guard",
	fearless: "banner",
	flankingStrike: "strike",
	rallyingBanner: "banner",
	riseUp: "heal",
	rousingSpeech: "banner",
	pressTheAttack: "strike",
	marshal: "read",
	standardBearer: "banner",
	finishingBlow: "bash",
	steelResolve: "guard",
	braceForImpact: "guard",
	gritYourTeeth: "banner",
	bullRush: "bash",
	unbowed: "strike",
	shieldSlam: "bash",
	bulwark: "guard",
	entrench: "guard",
	stoneskin: "guard",
	ironWall: "guard",
	battleScars: "banner",
	recklessSwing: "strike",
	bloodiedBlow: "strike",
	berserk: "curse",
	doubleTime: "volley",
	onMyMark: "volley",
	drillSergeant: "banner",
	fieldPromotion: "heal",
	eliteGuard: "banner",
	holdTheColors: "guard",
	rallyStrike: "strike",
	battleHymn: "banner",
	leadTheCharge: "bash",
	griffinBanner: "banner",
	markTarget: "read",
	spotter: "read",
	exploitWeakness: "strike",
	pincer: "volley",
	killOrder: "read",
	blessedBlade: "strike",
	searingLight: "strike",
	hammerOfDawn: "bash",
	judgment: "bash",
	zeal: "oath",
	dawnbringer: "oath",
	bless: "guard",
	healingLight: "heal",
	circleOfProtection: "guard",
	beaconOfHope: "heal",
	divineIntervention: "heal",
	sacrifice: "curse",
	penance: "strike",
	lifebond: "heal",
	crimsonVow: "curse",
	martyrdom: "curse",
	spikedShield: "bash",
	counterStance: "guard",
	standGuard: "banner",
	shoulderToShoulder: "guard",
	lastBastion: "banner"
};
function artFor(def) {
	if (ART$1[def.id]) return ART$1[def.id];
	if (def.rarity === "curse") return "curse";
	if (def.rarity === "order") return "banner";
	if (def.type === "attack") return "strike";
	return def.aspect === "wits" ? "read" : "guard";
}
/** Draws a torn-paper ink card centred on (x, y). The returned container is interactive over the card's area. */
function makeCard(scene, x, y, def, playable = true) {
	const c = scene.add.container(x, y);
	const curse = def.rarity === "curse";
	const order = def.rarity === "order";
	const parts = [
		scene.add.image(3, 5, `card_${curse ? "curse" : order ? "order" : "normal"}`).setScale(.5).setTintFill(0).setAlpha(.35),
		scene.add.image(0, 0, `card_${curse ? "curse" : order ? "order" : "normal"}`).setScale(.5),
		scene.add.image(-50, -45, `art_${artFor(def)}`).setOrigin(0, 0).setScale(.5)
	];
	if (!curse) parts.push(disp(scene, -44, -71, String(def.cost), 19, PAPER_CSS).setOrigin(.5));
	const nameLeft = curse ? -46 : -26;
	const maxName = 54 - nameLeft;
	const name = disp(scene, nameLeft, -66, def.name, 18, PAPER_CSS).setOrigin(0, .5);
	if (name.width > maxName) name.setFontSize(Math.max(12, Math.floor(18 * maxName / name.width)));
	parts.push(name);
	let size = curse ? 12.5 : 13.5;
	const rules = txt(scene, 0, 15, describeCard(def), size, INK_CSS, {
		align: "center",
		wordWrap: { width: 108 },
		lineSpacing: -1
	}).setOrigin(.5, 0);
	while (rules.height > 50 && size > 9.5) {
		size -= .5;
		rules.setFontSize(size);
	}
	parts.push(rules);
	const rare = def.rarity === "rare";
	const kind = order ? "Order" : curse ? "Curse" : (rare ? "Rare " : "") + TYPE_LABEL[def.type];
	const foot = curse ? kind : `${kind} · ${ASPECT[def.aspect].name}`;
	parts.push(txt(scene, 0, 72, foot, 11, order || rare ? RED_CSS : INK_CSS, { fontStyle: "italic" }).setOrigin(.5));
	c.add(parts);
	c.setSize(132, 186).setInteractive({ useHandCursor: true });
	if (!playable) c.setAlpha(.6);
	return c;
}
// src/ui/help.ts
/** Plain-language explanations of the game's terms, shown beside cards and in the guide. */
var KEYWORDS = [
	{
		term: "Block",
		match: /\bBlock\b/,
		text: "Soaks up damage before HP does. Lasts until the start of your next turn."
	},
	{
		term: "Vulnerable",
		match: /Vulnerable/,
		text: "Takes 50% more damage from attacks. Wears off by 1 each turn."
	},
	{
		term: "Weak",
		match: /\bWeak\b/,
		text: "Deals 25% less damage. Wears off by 1 each turn."
	},
	{
		term: "Strength",
		match: /Strength/,
		text: "Adds that much damage to every hit."
	},
	{
		term: "Inspiration",
		match: /Inspiration/,
		text: "Warlord: each companion action this turn gets +1 damage, Block or healing per point. Resets when your turn ends."
	},
	{
		term: "Leadership",
		match: /more Inspiration at the start/,
		text: "Gain that much Inspiration at the start of every turn. The Warlord always has 1."
	},
	{
		term: "Radiance",
		match: /Radiance/,
		text: "Paladin: adds to every card that says \"+ Radiance\". Lasts the whole fight. Earn it by keeping oaths."
	},
	{
		term: "Oath",
		match: /Oath/,
		text: "Swear one per turn. Keep it to gain Radiance; break it and lose half your Radiance."
	},
	{
		term: "Taunt",
		match: /Taunt|attack Korga|Enemies attack/,
		text: "Enemies must attack whoever is taunting this round."
	},
	{
		term: "Acts now",
		match: /acts? (now|again)|acts twice/,
		text: "Companions normally act after your turn. \"Acts now\" gives them an extra action right away."
	},
	{
		term: "Once per fight",
		match: /Once per fight/,
		text: "After you play it, it is gone until the next fight."
	},
	{
		term: "Lose HP",
		match: /Lose \d+ HP/,
		text: "Paid from your own health. Paying never knocks you out."
	},
	{
		term: "Mark",
		match: /Mark/,
		text: "Warlord: companions attack the most-Marked enemy first and deal that much extra to it. Lasts until it dies."
	},
	{
		term: "Leadership",
		match: /per Leadership/,
		text: "Leadership: the Inspiration you gain at the start of each turn (the Warlord starts with 1)."
	},
	{
		term: "Grit",
		match: /Grit/,
		text: "Fighter: gain 1 whenever an enemy attack lands on you, blocked or not (up to 10). Lasts the whole fight. Finishers spend it."
	},
	{
		term: "Hit back",
		match: /Hit back/,
		text: "Hurts the attacker every time it attacks you, even if your Block stops the blow."
	}
];
function keywordsIn(def) {
	const text = describeCard(def);
	const out = KEYWORDS.filter((k) => k.match.test(text) || k.term === "Oath" && def.effects.some((e) => e.kind === "oath"));
	if (def.type === "power") out.push({
		term: "Power",
		match: /x/,
		text: "Stays in effect for the whole fight once played."
	});
	if (def.rarity === "order") out.push({
		term: "Order",
		match: /x/,
		text: "A command for one companion. Needs that companion standing."
	});
	return out;
}
/** Each class's own mechanic, for the guide and the first-fight tip. */
var CLASS_HELP = {
	fighter: {
		title: "The Fighter: Grit",
		lines: [
			"Every enemy attack that lands on you gives you 1 Grit, even if your Block stops it all (up to 10).",
			"Grit lasts the whole fight. Finishers like Finishing Blow spend it all for a huge hit or a wall of Block.",
			"Taunt to pull attacks onto yourself: you protect the party and build Grit faster.",
			"Builds to look for: Iron Wall (Block that stays), Battle Scars (stronger when hurt), Bodyguard (protect and hit back)."
		]
	},
	warlord: {
		title: "The Warlord: Inspiration",
		lines: [
			"Your cards build Inspiration. Each companion action gets +1 damage, Block or healing per point.",
			"Companions act after your turn, so build Inspiration first, then end your turn and watch them cash it in.",
			"You gain 1 Inspiration every turn. It resets when your turn ends, so spend it.",
			"Forward! makes every companion act right now, with the bonus.",
			"Builds to look for: Command (the whole party acts again and again), Banner (Leadership that keeps growing), Tactics (Mark a target and tear it apart)."
		]
	},
	paladin: {
		title: "The Paladin: Oaths and Radiance",
		lines: [
			"Oath cards are free. Swear one per turn; the band shows your progress.",
			"Keep it: gain Radiance for the rest of the fight. Break it: lose half your Radiance.",
			"Radiance adds to every card marked \"+ Radiance\": Smite, Shield of Faith, Lay on Hands...",
			"Your healing costs your own HP, but paying can never knock you out.",
			"Builds to look for: Smite (Radiance into holy damage), Sanctuary (heal and shield the party), Martyr (pay HP for Radiance)."
		]
	}
};
var BASICS = [
	"Cards cost energy (the blot by your hand). You get 3 each turn.",
	"Red arcs show who each enemy will hit next. The number is the damage.",
	"Companions act on their own after your turn. Their next move is shown above their name.",
	"Tap an enemy to aim cards that need a target."
];
/** A torn-paper note with lines of text. Returns the container; width in px. */
function notePanel(scene, x, y, rows, width = 220, title) {
	const c = scene.add.container(x, y).setDepth(80);
	const items = [];
	let yy = 10;
	if (title) {
		const t = disp(scene, 12, yy, title, 19, INK_CSS);
		items.push(t);
		yy += t.height + 4;
	}
	for (const r of rows) {
		if (r.term) {
			const t = disp(scene, 12, yy, r.term, 15, RED_CSS);
			items.push(t);
			yy += t.height;
		}
		const b = txt(scene, 12, yy, r.text, 12.5, INK_CSS, {
			wordWrap: { width: width - 24 },
			lineSpacing: -1
		});
		items.push(b);
		yy += b.height + 6;
	}
	const h = yy + 4;
	const g = scene.add.graphics();
	g.fillStyle(0, .35).fillRect(4, 5, width, h);
	g.fillStyle(PAPER, 1).fillRect(0, 0, width, h);
	g.lineStyle(2.5, INK, 1).strokeRect(0, 0, width, h);
	g.lineStyle(1, RED, .8).lineBetween(8, 4, width - 8, 4);
	c.add([g, ...items]);
	c.setSize(width, h);
	c.setX(Phaser.Math.Clamp(x, 6, 960 - width - 6));
	c.setY(Phaser.Math.Clamp(y, 6, 540 - h - 6));
	return c;
}
// src/scenes/CombatScene.ts
var BAND_Y = 432;
var FLOOR_Y = 320;
/** Up to 3 enemy spots on the floor. A big enemy takes two neighbouring spots. */
var SLOTS = [
	570,
	715,
	860
];
var BIG = /* @__PURE__ */ new Set(["brute"]);
/** Transparent pixels added above and beside each sprite to make room for its paper halo. */
var HALO_PAD = 8;
var HAND_SCALE = .75;
var HAND_Y = 540 - 186 * HAND_SCALE / 2 - 3;
/** Hero art: x of the feet, display height, feet y (feet sit below the band so legs are hidden). */
var HERO_ART = {
	fighter: {
		key: "fighter",
		x: 364,
		h: 318,
		feet: 540
	},
	warlord: {
		key: "warlord",
		x: 364,
		h: 336,
		feet: 544
	},
	paladin: {
		key: "paladin",
		x: 364,
		h: 326,
		feet: 544
	}
};
var FIGHTER = HERO_ART.fighter;
var ALLY_X = [222, 92];
var ALLY_ART = {
	archer: {
		key: "wren",
		h: 300,
		feet: 536
	},
	cleric: {
		key: "aldo",
		h: 292,
		feet: 540
	},
	merc: {
		key: "korga",
		h: 336,
		feet: 548
	}
};
/** Enemy art: display height, empty pixels under the feet in the cutout, width of the feet for the shadow. */
var FOE_ART = {
	goblin: {
		h: 120,
		lift: 10,
		feet: 46
	},
	slime: {
		h: 104,
		lift: 4,
		feet: 92
	},
	wolf: {
		h: 136,
		lift: 6,
		feet: 96
	},
	brute: {
		h: 196,
		lift: 4,
		feet: 82
	},
	runt: {
		h: 96,
		lift: 8,
		feet: 38
	},
	shaman: {
		h: 128,
		lift: 8,
		feet: 50
	},
	spider: {
		h: 132,
		lift: 10,
		feet: 84
	},
	archer: {
		h: 152,
		lift: 6,
		feet: 50
	},
	drowned: {
		h: 150,
		lift: 6,
		feet: 52
	},
	warchief: {
		h: 210,
		lift: 6,
		feet: 90
	}
};
var CombatScene = class extends Phaser.Scene {
	run;
	combat;
	layer;
	selected = null;
	busy = false;
	foeX = /* @__PURE__ */ new Map();
	/** Keyword notes beside the raised card, and any open help note. */
	cardTip = null;
	note = null;
	/** Sprites drawn this frame, so hit effects can find them. */
	sprites = /* @__PURE__ */ new Map();
	constructor() {
		super("Combat");
	}
	create(data) {
		this.run = data.run;
		this.combat = this.run.startFight();
		FIGHTER = HERO_ART[this.run.cls.art] ?? HERO_ART.fighter;
		this.selected = null;
		this.busy = false;
		this.placeFoes();
		hiDpi(this);
		const kind = this.run.mode === "map" ? this.run.pendingFight?.kind : this.run.isFinalFight ? "elite" : "lair";
		music.play(kind === "boss" ? "grukk" : kind === "elite" ? "boss" : "battle", 1);
		const bg = this.run.mode === "map" ? `bg_${this.run.map.here.region}` : "arena";
		this.add.image(480, 270, this.textures.exists(bg) ? bg : "arena").setDisplaySize(960, 540);
		this.layer = this.add.container(0, 0);
		this.input.on("pointerup", (_p, over) => {
			if (over.length === 0 && this.selected !== null) {
				this.selected = null;
				this.render();
			}
		});
		this.render();
		const q = this.add.container(68, 24).setDepth(60);
		q.add([piece(this, "blot_ink", 0, 0, .5).setAlpha(.85), disp(this, 0, 1, "?", 22, PAPER_CSS).setOrigin(.5)]);
		q.setSize(36, 36).setInteractive({ useHandCursor: true }).on("pointerup", () => this.openGuide(false));
		if (this.run.fightIndex === 0 && !TIPPED.has(this.run)) {
			TIPPED.add(this.run);
			this.openGuide(true);
		}
	}
	/** A full-screen note: the class's mechanic (and the basics unless `classOnly`). Tap anywhere to close. */
	openGuide(classOnly) {
		this.closeNote();
		const help = CLASS_HELP[this.run.cls.id];
		const rows = help.lines.map((text) => ({ text }));
		if (!classOnly) rows.push({ text: "" }, ...BASICS.map((text) => ({ text })));
		const veil = this.add.rectangle(480, 270, 960, 540, 0, .45).setDepth(79).setInteractive();
		const panel = notePanel(this, 250, 70, [...rows, { text: classOnly ? "Tap anywhere to begin." : "Tap anywhere to close." }], 460, help.title);
		panel.setY(Math.max(40, (540 - panel.height) / 2 - 20));
		const wrap = this.add.container(0, 0, [veil, panel]).setDepth(79);
		veil.on("pointerup", () => this.closeNote());
		this.note = wrap;
	}
	/** A small note pinned near a spot, e.g. explaining a hero's stats. Tap anywhere to close. */
	openNote(x, y, rows, title) {
		this.closeNote();
		const veil = this.add.rectangle(480, 270, 960, 540, 0, .01).setDepth(79).setInteractive();
		const panel = notePanel(this, x, y, rows, 250, title);
		panel.setY(Math.min(panel.y, BAND_Y - panel.height - 8));
		veil.on("pointerup", () => this.closeNote());
		this.note = this.add.container(0, 0, [veil, panel]).setDepth(79);
	}
	closeNote() {
		this.note?.destroy(true);
		this.note = null;
	}
	/** Tapping a hero's stats in the band explains what's going on with them. */
	explain(side) {
		const c = this.combat;
		const x = this.xOf(side) - 125;
		const rows = [];
		if (side === "hero") {
			const cls = this.run.cls;
			if (cls.id === "warlord") rows.push({
				term: `Inspiration ${c.inspiration}`,
				text: `Each companion action this turn gets +${c.inspiration}. Resets when your turn ends; you gain 1 at the start of every turn.`
			});
			if (cls.id === "paladin") {
				rows.push({
					term: `Radiance ${c.radiance}`,
					text: `Adds +${c.radiance} to every "+ Radiance" card. Lasts the whole fight.`
				});
				rows.push({
					term: "Oath",
					text: c.oathProgress() ?? "No oath sworn this turn. Oath cards are free: keep one to gain Radiance, break it to lose half."
				});
			}
			if (cls.id === "fighter") rows.push({
				term: `Grit ${c.grit}`,
				text: `${CLASS_HELP.fighter.lines[0]} Finishers spend it.`
			});
		} else {
			const a = c.companions.find((m) => m.side === side);
			if (a.hp <= 0) rows.push({ text: `${a.def.name} is down and won't act this fight unless revived.` });
			else {
				const mv = c.intentOf(a);
				rows.push({ text: `Acts on their own after your turn. Next: ${mv.name}.` });
				if (c.inspiration) rows.push({
					term: "Inspired",
					text: `+${c.inspiration} from your Inspiration is already in the number shown.`
				});
			}
		}
		const who = c.bySide(side);
		for (const [k, n] of Object.entries(who.statuses)) {
			if (!n || k === "inspiration" || k === "radiance") continue;
			const kw = KW_FOR[k];
			if (kw) rows.push({
				term: `${statusName(k)} ${n}`,
				text: kw
			});
		}
		if (who.block) rows.push({
			term: `Block ${who.block}`,
			text: "Soaks up damage before HP. Gone at the start of your next turn."
		});
		this.openNote(x, 292, rows, side === "hero" ? this.run.cls.name : who.name);
	}
	/** Give each enemy a fixed floor spot for the whole fight (big ones span two spots). */
	placeFoes() {
		this.foeX.clear();
		if (this.combat.enemies.some((e) => e.def.boss)) return this.placeNewFoes();
		let slot = 0;
		for (const e of this.combat.enemies) if (BIG.has(e.def.id) && slot + 1 < SLOTS.length) {
			this.foeX.set(e.uid, (SLOTS[slot] + SLOTS[slot + 1]) / 2);
			slot += 2;
		} else {
			this.foeX.set(e.uid, SLOTS[Math.min(slot, SLOTS.length - 1)]);
			slot += 1;
		}
	}
	/** Boss fights: the boss holds the middle spot; anyone else (reinforcements too) takes a free side spot. */
	placeNewFoes() {
		const taken = /* @__PURE__ */ new Set();
		for (const e of this.combat.enemies) if (e.hp > 0 && this.foeX.has(e.uid)) taken.add(this.foeX.get(e.uid));
		for (const e of this.combat.enemies) {
			if (e.hp <= 0 || this.foeX.has(e.uid)) continue;
			const x = (e.def.boss ? [
				SLOTS[1],
				SLOTS[0],
				SLOTS[2]
			] : [
				SLOTS[0],
				SLOTS[2],
				SLOTS[1]
			]).find((p) => !taken.has(p)) ?? SLOTS[0];
			this.foeX.set(e.uid, x);
			taken.add(x);
		}
	}
	/** Texture for an enemy: its own art if loaded, else what it borrows. */
	foeKey(e) {
		const key = e.def.art ?? e.def.id;
		return this.textures.exists(key) ? key : "goblin";
	}
	allyIndex(side) {
		return this.combat.companions.findIndex((c) => c.side === side);
	}
	xOf(side) {
		if (side === "hero") return FIGHTER.x;
		if (side.startsWith("ally:")) return ALLY_X[this.allyIndex(side)] ?? ALLY_X[0];
		const e = this.combat.enemies.find((x) => x.side === side);
		return e ? this.foeX.get(e.uid) ?? SLOTS[0] : SLOTS[0];
	}
	/** Roughly where a figure's head is, for arcs and floating numbers. */
	headOf(side) {
		const x = this.xOf(side);
		if (side === "hero") return {
			x,
			y: FIGHTER.feet - FIGHTER.h + 40
		};
		if (side.startsWith("ally:")) {
			const art = ALLY_ART[this.combat.companions[this.allyIndex(side)]?.def.id ?? "archer"];
			return {
				x,
				y: art.feet - art.h + 40
			};
		}
		const art = FOE_ART[this.combat.enemies.find((q) => q.side === side)?.def.id ?? "goblin"] ?? FOE_ART.goblin;
		return {
			x,
			y: FLOOR_Y + art.lift - art.h + 20
		};
	}
	shortName(side) {
		return side === "hero" ? "you" : this.combat.bySide(side)?.name ?? "?";
	}
	render() {
		this.layer.removeAll(true);
		this.sprites.clear();
		const c = this.combat;
		const L = this.layer;
		if (c.enemies.some((e) => e.def.boss)) this.placeNewFoes();
		c.enemies.forEach((e) => this.drawEnemy(e));
		this.drawAimArcs();
		[...c.companions].map((a, i) => ({
			a,
			i
		})).reverse().forEach(({ a }) => this.drawCompanion(a));
		this.drawHeroSprite();
		L.add(piece(this, "band", 480, 477));
		const insp = c.inspiration;
		const cls = this.run.cls.id;
		this.drawHeroStats(FIGHTER.x, this.run.cls.name, c.player, cls === "warlord" ? {
			icon: "up",
			value: String(insp),
			move: insp ? `Inspiration: companions +${insp}` : "Inspiration"
		} : cls === "paladin" ? {
			icon: "up",
			value: String(c.radiance),
			move: c.oathProgress() ?? "Radiance"
		} : {
			icon: "up",
			value: String(c.grit),
			move: c.grit ? `Grit ${c.grit}: finishers hit harder` : "Grit: take hits to earn it"
		});
		c.companions.forEach((a) => this.drawCompanionStats(a));
		const shade = {
			stroke: INK_CSS,
			strokeThickness: 5
		};
		const where = this.run.mode === "map" ? {
			lair: "Lair",
			elite: "Elite",
			ruins: "Ambush",
			boss: "The Fortress"
		}[this.run.pendingFight?.kind ?? "lair"] ?? "Battle" : `Fight ${roman(this.run.fightIndex + 1)} of ${roman(GAUNTLET.length)}`;
		L.add(disp(this, 938, 12, `${where} · Turn ${c.turn}`, 24, PAPER_CSS, shade).setOrigin(1, 0));
		L.add(txt(this, 938, 44, `Rations ${this.run.rations} · Torches ${this.run.torches}`, 14, PAPER_CSS, {
			fontStyle: "italic",
			...shade
		}).setOrigin(1, 0));
		L.add(piece(this, "blot_paper", 470, 478, .86));
		L.add(disp(this, 470, 472, `${c.player.energy}/${c.player.maxEnergy}`, 24, INK_CSS).setOrigin(.5));
		L.add(txt(this, 470, 491, "energy", 10, INK_CSS, { fontStyle: "italic" }).setOrigin(.5));
		L.add(txt(this, 470, 524, `Draw ${c.drawPile.length} · Discard ${c.discard.length}`, 11, PAPER_CSS, { fontStyle: "italic" }).setOrigin(.5));
		const end = button(this, 878, 96, "End Turn", () => this.onEndTurn(), 124, 44, true);
		if (this.busy || c.outcome !== "ongoing") end.disableInteractive().setAlpha(.45);
		L.add(end);
		this.drawHand();
		if (this.selected !== null) L.add(disp(this, (SLOTS[0] + SLOTS[2]) / 2, 64, "Choose a target", 22, RED_CSS, HALO).setOrigin(.5));
	}
	drawHeroSprite() {
		const img = this.add.image(FIGHTER.x, FIGHTER.feet, FIGHTER.key).setOrigin(.5, 1);
		img.setScale(FIGHTER.h / (img.height - HALO_PAD));
		if (this.combat.player.hp <= 0) img.setTint(6710886).setAlpha(.6);
		this.layer.add(img);
		this.sprites.set(HERO, img);
	}
	drawCompanion(a) {
		const art = ALLY_ART[a.def.id];
		const x = this.xOf(a.side);
		const img = this.add.image(x, art.feet, art.key).setOrigin(.5, 1);
		img.setScale(art.h / (img.height - HALO_PAD));
		if (a.hp <= 0) img.setTint(5592405).setAlpha(.55);
		this.layer.add(img);
		this.sprites.set(a.side, img);
	}
	/** Name, brush health bar and numbers inside the ink band (paper on ink). */
	drawHeroStats(x, name, who, intent) {
		const L = this.layer;
		const top = 444;
		const zone = this.add.zone(x, 486, 170, 100).setInteractive({ useHandCursor: true });
		zone.on("pointerup", () => this.explain(who.side));
		L.add(zone);
		if (intent) {
			const row = this.add.container(x, 450);
			const ic = piece(this, `ic_${intent.icon}_paper`, 0, 0, .36);
			const v = disp(this, 0, 0, intent.value, 17, PAPER_CSS).setOrigin(0, .5);
			const m = txt(this, 0, 0, intent.move, 11.5, PAPER_CSS, { fontStyle: "italic" }).setOrigin(0, .5);
			const w = 18 + (intent.value ? v.width + 4 : 0) + m.width;
			ic.setX(-w / 2 + 8);
			v.setX(-w / 2 + 19);
			m.setX(-w / 2 + 19 + (intent.value ? v.width + 4 : 0));
			if (!intent.value) v.setVisible(false);
			row.add([
				ic,
				v,
				m
			]);
			L.add(row);
		}
		const nameY = top + (intent ? 26 : 18);
		const label = disp(this, x, nameY, name, 18, PAPER_CSS).setOrigin(.5);
		L.add(label);
		if (who.block > 0) this.blockBadge(x - label.width / 2 - 14, nameY, who.block, true);
		this.bar(x, nameY + 17, 104, who.hp, who.maxHp, "bar_paper");
		L.add(txt(this, x, nameY + 31, hpLine(who, this.combat.taunter === who.side), 12, PAPER_CSS).setOrigin(.5));
	}
	drawCompanionStats(a) {
		const x = this.xOf(a.side);
		if (a.hp <= 0) return this.drawHeroStats(x, a.def.name, a, {
			icon: "skull",
			value: "",
			move: "Down"
		});
		this.drawHeroStats(x, a.def.name, a, allyIntent(this.combat.intentOf(a), a, this.combat.inspiration));
	}
	bar(x, y, w, hp, max, back) {
		const b = this.add.image(x, y, back).setDisplaySize(w + 12, 22);
		const frac = Math.max(0, Math.min(1, hp / max));
		const r = this.add.image(x - w / 2 + 3, y, "bar_red").setOrigin(0, .5).setDisplaySize(Math.max(4, (w - 6) * frac) + 12, 17);
		if (hp <= 0) r.setVisible(false);
		this.layer.add([b, r]);
	}
	blockBadge(x, y, n, onInk) {
		this.layer.add(piece(this, onInk ? "ic_shield_paper" : "ic_shield_ink", x, y, .5));
		this.layer.add(disp(this, x, y + 1, String(n), 13, onInk ? INK_CSS : PAPER_CSS).setOrigin(.5));
	}
	drawEnemy(e) {
		const c = this.combat;
		const x = this.foeX.get(e.uid) ?? SLOTS[0];
		const art = FOE_ART[e.def.id] ?? FOE_ART.goblin;
		if (e.hp <= 0) return;
		const L = this.layer;
		const targeting = this.selected !== null;
		const sh = this.add.graphics();
		sh.fillStyle(INK, .22).fillEllipse(x + art.feet * .35, 321, art.feet * 2.1, art.feet * .32);
		sh.fillStyle(INK, .5).fillEllipse(x, 319, art.feet * 1.25, art.feet * .26);
		sh.fillStyle(INK, .85).fillEllipse(x, 319, art.feet * .9, art.feet * .15);
		if (targeting) sh.lineStyle(3, RED, .95).strokeEllipse(x, FLOOR_Y, Math.min(150, art.feet * 1.5 + 24), art.feet * .36 + 12);
		L.add(sh);
		const img = this.add.image(x, FLOOR_Y + art.lift, this.foeKey(e)).setOrigin(.5, 1);
		img.setScale(art.h / (img.height - HALO_PAD));
		L.add(img);
		this.sprites.set(e.side, img);
		const hit = this.add.zone(x, FLOOR_Y - art.h / 2, Math.max(90, img.displayWidth), art.h + 20).setInteractive({ useHandCursor: targeting });
		hit.on("pointerup", () => this.onEnemyTap(e.uid));
		L.add(hit);
		const head = FLOOR_Y + art.lift - art.h;
		const move = c.intentOf(e);
		const dmg = c.previewIntentDamage(e);
		let icon = "skull";
		let value = "";
		let label = move.name;
		if (dmg) {
			icon = "sword";
			value = dmg.times > 1 ? `${dmg.perHit}×${dmg.times}` : String(dmg.perHit);
			label = `${move.name}, at ${dmg.target.side === "hero" ? "you" : this.shortName(dmg.target.side)}`;
		} else if (move.intent.includes("defend")) {
			icon = "shield";
			label = move.intent.includes("buff") ? "Block + Buff" : move.intent.includes("debuff") ? "Block + Debuff" : "Block";
		} else if (move.intent.includes("buff")) {
			icon = "up";
			label = `${move.name} (buff)`;
		} else if (move.intent.includes("debuff")) label = `${move.name} (debuff)`;
		if (move.desc && !dmg) label = move.desc;
		const py = head - 10;
		L.add(txt(this, x, py, hpLine(e, false), 12, INK_CSS, HALO).setOrigin(.5, 1));
		this.bar(x, py - 22, 72, e.hp, e.maxHp, "bar_ink");
		const nm = disp(this, x, py - 38, e.def.name, 17, INK_CSS, HALO).setOrigin(.5);
		L.add(nm);
		if (e.block > 0) this.blockBadge(x - nm.width / 2 - 14, py - 38, e.block, false);
		const row = this.add.container(x, py - 60);
		const ic = piece(this, `ic_${icon}_${dmg ? "red" : "ink"}`, 0, 0, .44);
		const v = disp(this, 0, 0, value, 21, dmg ? RED_CSS : INK_CSS, HALO).setOrigin(0, .5);
		const m = txt(this, 0, 0, label, 12, INK_CSS, {
			fontStyle: "italic",
			...HALO
		}).setOrigin(0, .5);
		const w = 22 + (value ? v.width + 4 : 0) + m.width;
		ic.setX(-w / 2 + 10);
		v.setX(-w / 2 + 23).setVisible(!!value);
		m.setX(-w / 2 + 23 + (value ? v.width + 4 : 0));
		row.add([
			ic,
			v,
			m
		]);
		L.add(row);
	}
	/** Dotted red arcs from each attacking enemy to whoever it's going to hit. */
	drawAimArcs() {
		const g = this.add.graphics();
		for (const e of this.combat.enemies) {
			if (e.hp <= 0) continue;
			const dmg = this.combat.previewIntentDamage(e);
			if (!dmg) continue;
			const x0 = (this.foeX.get(e.uid) ?? SLOTS[0]) - 34;
			const art = FOE_ART[e.def.id] ?? FOE_ART.goblin;
			const y0 = FLOOR_Y + art.lift - art.h - 60;
			const to = this.headOf(dmg.target.side);
			const x1 = to.x + 24;
			const y1 = to.y - 20;
			const cx = (x0 + x1) / 2;
			const cy = Math.min(y0, y1) - 70;
			const curve = new Phaser.Curves.QuadraticBezier(new Phaser.Math.Vector2(x0, y0), new Phaser.Math.Vector2(cx, cy), new Phaser.Math.Vector2(x1, y1));
			const len = curve.getLength();
			g.fillStyle(RED, .9);
			for (const p of curve.getSpacedPoints(Math.floor(len / 9))) g.fillCircle(p.x, p.y, 1.5);
			const tip = curve.getPoint(1);
			const back = curve.getPoint(Math.max(0, 1 - 14 / len));
			const a = Math.atan2(tip.y - back.y, tip.x - back.x);
			g.lineStyle(2.4, RED, .95);
			g.lineBetween(tip.x, tip.y, tip.x - 11 * Math.cos(a - .5), tip.y - 11 * Math.sin(a - .5));
			g.lineBetween(tip.x, tip.y, tip.x - 11 * Math.cos(a + .5), tip.y - 11 * Math.sin(a + .5));
		}
		this.layer.add(g);
	}
	showCardTip(def, x) {
		this.hideCardTip();
		const rows = keywordsIn(def);
		if (!rows.length) return;
		const w = 210;
		const left = x - 66 - w - 8 >= 6 ? x - 66 - w - 8 : x + 66 + 8;
		this.cardTip = notePanel(this, left, 0, rows, w);
		this.cardTip.setY(344 - Math.max(0, this.cardTip.height - 186));
	}
	hideCardTip() {
		this.cardTip?.destroy(true);
		this.cardTip = null;
	}
	drawHand() {
		this.hideCardTip();
		const hand = this.combat.hand;
		const n = hand.length;
		const cw = 132 * HAND_SCALE;
		const span = 438 - cw;
		const step = n > 1 ? Math.min(cw + 4, span / (n - 1)) : 0;
		const x0 = 733 - step * (n - 1) / 2;
		hand.forEach((card, i) => {
			const playable = this.combat.canPlay(i) && !this.busy;
			const isSel = this.selected === i;
			const tilt = n > 1 ? (i - (n - 1) / 2) * (10 / Math.max(4, n)) : 0;
			const view = makeCard(this, x0 + step * i, HAND_Y, card.def, playable);
			const home = x0 + step * i;
			const rest = () => {
				view.setScale(HAND_SCALE).setY(HAND_Y).setX(home).setAngle(tilt).setDepth(0);
				if (!isSel) this.hideCardTip();
			};
			const lift = () => {
				view.setScale(1).setY(441).setAngle(0).setX(Phaser.Math.Clamp(home, 70, 890));
				this.showCardTip(card.def, view.x);
			};
			rest();
			if (isSel) lift();
			view.on("pointerover", () => {
				if (isSel) return;
				lift();
				this.layer.bringToTop(view);
			});
			view.on("pointerout", () => !isSel && rest());
			view.on("pointerup", () => this.onCardTap(i));
			this.layer.add(view);
			if (isSel) this.layer.bringToTop(view);
		});
	}
	onCardTap(i) {
		if (this.busy) return;
		const c = this.combat;
		const why = c.whyNot(i);
		if (why) return this.floatText(why, FIGHTER.x, 180, PAPER_CSS, 0, INK_CSS);
		if (this.selected === i) {
			this.selected = null;
			return this.render();
		}
		if (c.hand[i].def.targeted && c.livingEnemies.length > 1) {
			this.selected = i;
			return this.render();
		}
		this.selected = null;
		c.play(i);
		this.afterAction();
	}
	onEnemyTap(uid) {
		if (this.selected === null || this.busy) return;
		const i = this.selected;
		this.selected = null;
		this.combat.play(i, uid);
		this.afterAction();
	}
	onEndTurn() {
		if (this.busy) return;
		this.selected = null;
		this.busy = true;
		this.render();
		this.time.delayedCall(250, () => {
			this.combat.endTurn();
			this.busy = false;
			this.afterAction();
		});
	}
	afterAction() {
		const events = this.combat.events.splice(0);
		const ghosts = events.filter((e) => e.type === "death").map((e) => e.target).map((side) => this.ghostOf(side)).filter((g) => !!g);
		this.render();
		ghosts.forEach((g) => this.tweens.add({
			targets: g,
			alpha: 0,
			y: g.y + 8,
			scaleY: g.scaleY * .9,
			duration: 700,
			onComplete: () => g.destroy()
		}));
		this.playEvents(events);
		const outcome = this.combat.outcome;
		if (outcome === "ongoing") return;
		this.busy = true;
		this.render();
		music.stop(outcome === "won" ? .6 : 1.2);
		if (outcome === "won" && !this.run.isFinalFight) music.sting("victory");
		this.time.delayedCall(1100, () => {
			if (outcome === "lost") return this.scene.start("End", {
				run: this.run,
				won: false
			});
			const finished = this.run.isFinalFight;
			const healed = this.run.finishFight(this.combat);
			if (finished) this.scene.start("End", {
				run: this.run,
				won: true
			});
			else if (this.run.pendingRecruit) this.scene.start("Recruit", {
				run: this.run,
				healed
			});
			else this.scene.start("Reward", {
				run: this.run,
				healed
			});
		});
	}
	/** A copy of a slain enemy's sprite that lingers and fades after the board is redrawn. */
	ghostOf(side) {
		const s = this.sprites.get(side);
		if (!s || side === "hero" || side.startsWith("ally:")) return null;
		return this.add.image(s.x, s.y, s.texture.key).setOrigin(.5, 1).setScale(s.scaleX, s.scaleY).setTint(9079434).setDepth(5);
	}
	playEvents(events) {
		const stagger = /* @__PURE__ */ new Map();
		let t = 0;
		for (const ev of events) {
			if (ev.type === "death") continue;
			const k = stagger.get(ev.target) ?? 0;
			stagger.set(ev.target, k + 1);
			const head = this.headOf(ev.target);
			const x = head.x + (k % 2 ? 24 : -24);
			const y = head.y - 10 - k % 3 * 10;
			let s = "";
			let color = INK_CSS;
			let edge = PAPER_CSS;
			switch (ev.type) {
				case "hit":
					if (ev.amount === 0 && ev.blocked > 0) s = "Blocked";
					else {
						s = `-${ev.amount}`;
						color = RED_CSS;
					}
					if (ev.amount > 0) this.time.delayedCall(t, () => this.hurt(ev.target));
					break;
				case "block":
					s = `+${ev.amount} Block`;
					break;
				case "heal":
					s = `+${ev.amount}`;
					color = "#2f6b2a";
					break;
				case "status":
					s = `${statusName(ev.status)} ${ev.amount}`;
					break;
				case "taunt":
					s = "Taunt!";
					color = RED_CSS;
					break;
				case "act":
					s = ev.name;
					color = PAPER_CSS;
					edge = INK_CSS;
			}
			this.floatText(s, x, y, color, t, edge);
			t += 120;
		}
	}
	/** Red flash and a jolt on whoever was hit. */
	hurt(side) {
		const s = this.sprites.get(side);
		this.cameras.main.shake(90, side === "hero" ? .006 : .003);
		if (!s || !s.active) return;
		s.setTint(0xff7a6a);
		const x = s.x;
		this.tweens.add({
			targets: s,
			x: x + 6,
			duration: 45,
			yoyo: true,
			repeat: 1,
			onComplete: () => {
				s.setX(x);
				if (s.active) s.clearTint();
			}
		});
	}
	floatText(s, x, y, color, delay = 0, edge = PAPER_CSS) {
		const t = disp(this, x, y, s, 26, color, {
			stroke: edge,
			strokeThickness: 5
		}).setOrigin(.5).setDepth(50).setAlpha(0);
		this.tweens.add({
			targets: t,
			alpha: 1,
			y: y - 10,
			duration: 120,
			delay
		});
		this.tweens.add({
			targets: t,
			alpha: 0,
			y: y - 50,
			duration: 600,
			delay: delay + 650,
			onComplete: () => t.destroy()
		});
	}
};
/** A companion's upcoming action as an ink stamp, a number and the move name, e.g. (drop) 3 Mend. */
function allyIntent(move, who, boost = 0) {
	for (const e of move.effects) {
		if (e.kind === "damage") {
			const n = Math.max(0, Math.floor((e.amount + boost + (who.statuses.strength ?? 0)) * (who.statuses.weak ? .75 : 1)));
			return {
				icon: "sword",
				value: String(n),
				move: boost ? `${move.name} (+${boost})` : move.name
			};
		}
		if (e.kind === "heal") return {
			icon: "drop",
			value: String(e.amount + boost),
			move: boost ? `${move.name} (+${boost})` : move.name
		};
		if (e.kind === "block") {
			const label = move.effects.some((f) => f.kind === "taunt") ? `${move.name} + Taunt` : move.name;
			return {
				icon: "shield",
				value: String(e.amount + boost),
				move: boost ? `${label} (+${boost})` : label
			};
		}
	}
	return {
		icon: "up",
		value: "",
		move: move.name
	};
}
/** Runs that have already seen their first-fight tip. */
var TIPPED = /* @__PURE__ */ new WeakSet();
var KW_FOR = {
	vulnerable: "Takes 50% more damage from attacks. Wears off by 1 each turn.",
	weak: "Deals 25% less damage. Wears off by 1 each turn.",
	strength: "Adds that much damage to every hit.",
	banner: "Gain that much Inspiration at the start of every turn.",
	ward: "Can't lose HP this round.",
	aura: "Each turn, every companion gains Block equal to your Radiance.",
	fortify: "Iron Wall: your Block no longer wears off at the start of your turn.",
	plating: "Stoneskin: gain this much Block at the start of each turn.",
	scars: "Battle Scars: whenever an attack hurts you, gain this much Strength.",
	berserk: "Berserk: 1 extra energy each turn, and lose 2 HP each turn.",
	thorns: "Spikes: deal this much damage back to every enemy that attacks you.",
	drill: "Drill: gain this much Block whenever a companion acts.",
	veteran: "Veterans: every companion action gets this much extra.",
	keepInspiration: "Griffin Banner: Inspiration no longer resets when your turn ends.",
	marked: "Marked: companions attack it first and deal this much extra to it.",
	zeal: "Zeal: kept oaths give this much more Radiance.",
	beacon: "Beacon of Hope: heal every companion this much at the start of each turn.",
	vow: "Crimson Vow: gain this much Radiance whenever you pay HP.",
	retaliate: "Counter: this round, deal this much damage back to every enemy that attacks you."
};
function hpLine(who, taunting) {
	const tags = statusText(who.statuses);
	if (taunting) tags.unshift("Taunting");
	return `${Math.max(0, who.hp)}/${who.maxHp}${tags.length ? " · " + tags.join(", ") : ""}`;
}
function roman(n) {
	return [
		"0",
		"I",
		"II",
		"III",
		"IV",
		"V",
		"VI",
		"VII",
		"VIII",
		"IX",
		"X"
	][n] ?? String(n);
}
function statusName(s) {
	return {
		vulnerable: "Vulnerable",
		weak: "Weak",
		strength: "Strength",
		inspiration: "Inspiration",
		banner: "Leadership",
		radiance: "Radiance",
		ward: "Warded",
		aura: "Aura",
		fortify: "Iron Wall",
		plating: "Stoneskin",
		scars: "Battle Scars",
		berserk: "Berserk",
		thorns: "Spikes",
		retaliate: "Counter",
		drill: "Drill",
		veteran: "Veterans",
		keepInspiration: "Griffin Banner",
		marked: "Marked",
		zeal: "Zeal",
		beacon: "Beacon",
		vow: "Crimson Vow"
	}[s] ?? s;
}
/** Status tags under a health bar (Inspiration has its own line in the band). */
function statusText(st) {
	return Object.entries(st).filter(([k, n]) => n && k !== "inspiration" && k !== "radiance" && k !== "banner" && k !== "grit").map(([k, n]) => k === "fortify" || k === "keepInspiration" ? statusName(k) : `${statusName(k)} ${n}`);
}
/** What one flipped card contributes to a check of the given aspect. */
function cardValue(card, aspect) {
	if (card.rarity === "curse") return -1;
	return card.aspect === aspect ? 1 : 0;
}
/**
* A press-your-luck skill check: flip cards from a shuffled copy of the deck, +1 for each card of the
* check's aspect. After the free flips the player may pay a supply per extra flip until they pass or give up.
*/
var SkillCheck = class {
	aspect;
	target;
	bonuses;
	pile;
	flipped = [];
	extraFlips = 0;
	constructor(rng, deck, aspect, target, bonuses = []) {
		this.aspect = aspect;
		this.target = target;
		this.bonuses = bonuses;
		this.pile = shuffle(rng, deck);
	}
	get bonusTotal() {
		return this.bonuses.reduce((s, b) => s + b.amount, 0);
	}
	get total() {
		return this.bonusTotal + this.flipped.reduce((s, c) => s + cardValue(c.def, this.aspect), 0);
	}
	get passed() {
		return this.total >= this.target;
	}
	/** Great success needs the margin within the free flips (pushing can only scrape a pass). */
	get great() {
		return this.extraFlips === 0 && this.total >= this.target + 2;
	}
	get freeFlipsLeft() {
		return Math.max(0, Math.min(5 - this.flipped.length, this.pile.length));
	}
	get canPush() {
		return this.freeFlipsLeft === 0 && !this.passed && this.pile.length > 0;
	}
	/** Flip the next card. Returns it, or undefined if the pile is empty. */
	flip(paid = false) {
		const c = this.pile.pop();
		if (!c) return void 0;
		if (paid) this.extraFlips++;
		this.flipped.push(c);
		return c;
	}
};
/** Chance of passing with only the free flips, estimated by simulation. */
function passChance(rng, deck, aspect, target, bonus, trials = 600) {
	let pass = 0;
	for (let t = 0; t < trials; t++) {
		const pile = shuffle(rng, deck);
		let total = bonus;
		for (let i = 0; i < 5 && i < pile.length; i++) total += cardValue(pile[i].def, aspect);
		if (total >= target) pass++;
	}
	return pass / trials;
}
function oddsLabel(p) {
	if (p >= .995) return "Certain";
	if (p >= .75) return "Likely";
	if (p >= .45) return "Even odds";
	if (p >= .2) return "Risky";
	if (p > .005) return "Long shot";
	return "Hopeless";
}
// src/scenes/EncounterScene.ts
var FLIP_MS = 420;
var MINI = .6;
/** A random encounter: pick an option, resolve its press-your-luck skill check, apply the outcome. */
var EncounterScene = class extends Phaser.Scene {
	run;
	enc;
	layer;
	constructor() {
		super("Encounter");
	}
	create(data) {
		backdrop(this);
		music.play("explore");
		this.run = data.run;
		this.enc = this.run.nextEncounter();
		this.layer = this.add.container(0, 0);
		this.showChoices();
	}
	clear() {
		this.layer.removeAll(true);
		this.tweens.killAll();
		this.time.removeAllEvents();
		const r = this.run;
		const party = r.party.length ? r.party.map((m) => `${COMPANIONS[m.id].name} ${m.hp}/${m.maxHp}`).join(", ") : "none";
		this.layer.add(txt(this, 16, 12, `HP ${r.hp}/${r.maxHp}   ·   Rations ${r.rations}   ·   Torches ${r.torches}   ·   Party: ${party}`, 14, COLORS.dim));
	}
	showChoices() {
		this.clear();
		const L = this.layer;
		const companion = this.enc.companion ? COMPANIONS[this.enc.companion].name : null;
		L.add(txt(this, 480, 62, this.enc.title, 30, "#e8c98a", { fontStyle: "bold" }).setOrigin(.5));
		if (companion) L.add(txt(this, 480, 92, `${companion}'s story`, 13, "#a8e6a0").setOrigin(.5));
		L.add(txt(this, 480, 130, this.enc.text, 18, COLORS.text, {
			align: "center",
			wordWrap: { width: 760 },
			lineSpacing: 4
		}).setOrigin(.5, 0));
		const top = 230;
		this.enc.options.forEach((o, i) => this.optionButton(o, top + i * 74));
	}
	optionButton(o, y) {
		const w = 760;
		const h = 62;
		const ok = this.run.canAfford(o);
		const c = this.add.container(480, y);
		const g = this.add.graphics();
		const draw = (hover) => g.clear().fillStyle(hover && ok ? 3813702 : 2761779).fillRoundedRect(-380, -31, w, h, 10).lineStyle(2, hover && ok ? 0xe8c98a : 5063257).strokeRoundedRect(-380, -31, w, h, 10);
		draw(false);
		c.add(g);
		c.add(txt(this, -360, -10, o.label, 19).setOrigin(0, .5));
		const tags = [];
		if (o.cost?.rations) tags.push(`Costs ${o.cost.rations} ration${o.cost.rations > 1 ? "s" : ""}`);
		if (o.cost?.torches) tags.push(`Costs ${o.cost.torches} torch${o.cost.torches > 1 ? "es" : ""}`);
		if (!o.check && !o.cost) tags.push("No check");
		c.add(txt(this, -360, 14, tags.join("  ·  "), 13, ok ? COLORS.dim : COLORS.bad).setOrigin(0, .5));
		if (o.check) {
			const a = ASPECT[o.check.aspect];
			const bonus = this.run.checkBonuses(o.check.aspect);
			const p = this.run.odds(o.check.aspect, o.check.target);
			c.add(txt(this, w / 2 - 20, -10, `${a.name} ${o.check.target}`, 19, a.css, { fontStyle: "bold" }).setOrigin(1, .5));
			const extra = bonus.length ? `  (+${bonus.length} from ${bonus.map((b) => b.source).join(", ")})` : "";
			c.add(txt(this, w / 2 - 20, 14, `${oddsLabel(p)}${extra}`, 13, COLORS.dim).setOrigin(1, .5));
		}
		if (!ok) c.setAlpha(.5);
		c.setSize(w, h).setInteractive({ useHandCursor: ok });
		c.on("pointerover", () => draw(true));
		c.on("pointerout", () => draw(false));
		c.on("pointerup", () => ok && this.choose(o));
		this.layer.add(c);
	}
	choose(o) {
		this.run.payCost(o);
		if (!o.check) return this.showResult(o.success, null);
		this.showCheck(o, this.run.startCheck(o.check.aspect, o.check.target));
	}
	showCheck(o, chk) {
		this.clear();
		const L = this.layer;
		const a = ASPECT[chk.aspect];
		L.add(txt(this, 480, 56, o.label, 26, COLORS.text, { fontStyle: "bold" }).setOrigin(.5));
		L.add(txt(this, 480, 92, `${a.name} check: reach ${chk.target}. Each ${a.name} card is +1, curses are -1.`, 15, a.css).setOrigin(.5));
		if (chk.bonuses.length) L.add(txt(this, 480, 116, chk.bonuses.map((b) => `+${b.amount} ${b.source}`).join("   "), 14, "#a8e6a0").setOrigin(.5));
		const total = txt(this, 480, 400, "", 30, COLORS.text, { fontStyle: "bold" }).setOrigin(.5);
		L.add(total);
		const updateTotal = () => total.setText(`${chk.total} / ${chk.target}`).setColor(chk.passed ? COLORS.good : COLORS.text);
		updateTotal();
		const slotX = (i) => 480 - (132 * MINI + 10) * (Math.max(5, chk.flipped.length) - 1) / 2 + i * (132 * MINI + 10);
		const placeAll = () => this.layer.list.filter((o) => o.getData("mini")).forEach((obj, i) => obj.setX(slotX(i)));
		const flipOne = (paid) => {
			const card = chk.flip(paid);
			if (!card) return;
			const i = chk.flipped.length - 1;
			const v = card.def.rarity === "curse" ? -1 : card.def.aspect === chk.aspect ? 1 : 0;
			const view = makeCard(this, slotX(i), 245, card.def).setScale(.1, MINI).setData("mini", true);
			view.disableInteractive();
			if (v === 0) view.setAlpha(.6);
			L.add(view);
			placeAll();
			this.tweens.add({
				targets: view,
				scaleX: MINI,
				duration: 160
			});
			if (v !== 0) {
				const t = txt(this, slotX(i), 160, v > 0 ? "+1" : "-1", 22, v > 0 ? COLORS.good : COLORS.bad, {
					fontStyle: "bold",
					stroke: "#000",
					strokeThickness: 4
				}).setOrigin(.5).setData("mini-label", true);
				L.add(t);
				view.setData("label", t);
			}
			this.layer.list.filter((o) => o.getData("mini")).forEach((obj) => {
				obj.getData("label")?.setX(obj.x);
			});
			updateTotal();
		};
		const decide = () => {
			if (chk.passed || !chk.canPush) return this.time.delayedCall(700, () => this.finishCheck(o, chk));
			const r = this.run;
			const short = chk.target - chk.total;
			L.add(txt(this, 480, 438, `Short by ${short}. Push on? Each extra card costs 1 ration (you have ${r.rations}).`, 15, "#f0c872").setOrigin(.5).setData("prompt", true));
			const push = button(this, 370, 488, "Push on (-1 ration)", () => {
				if (r.rations <= 0) return;
				r.rations--;
				this.layer.list.filter((x) => x.getData("prompt")).forEach((x) => x.destroy());
				flipOne(true);
				this.time.delayedCall(FLIP_MS, decide);
			}, 200, 46).setData("prompt", true);
			if (r.rations <= 0) push.disableInteractive().setAlpha(.4);
			const give = button(this, 590, 488, "Accept failure", () => this.finishCheck(o, chk), 200, 46).setData("prompt", true);
			L.add([push, give]);
		};
		for (let i = 0; i < chk.freeFlipsLeft; i++) this.time.delayedCall(300 + i * FLIP_MS, () => flipOne(false));
		this.time.delayedCall(300 + chk.freeFlipsLeft * FLIP_MS + 150, decide);
	}
	finishCheck(o, chk) {
		if (!chk.passed) return this.showResult(o.fail, "fail");
		if (chk.great && o.great) return this.showResult(o.great, "great");
		return this.showResult(o.success, chk.great ? "great" : "pass");
	}
	showResult(out, result) {
		const { lines, offer } = this.run.applyOutcome(out, this.enc.companion);
		if (result) music.sting(result === "fail" ? "fail" : "pass");
		this.clear();
		const L = this.layer;
		const heading = result === "great" ? "Great success!" : result === "pass" ? "Success" : result === "fail" ? "Failed" : this.enc.title;
		const color = result === "fail" ? COLORS.bad : result ? COLORS.good : "#e8c98a";
		L.add(txt(this, 480, 60, heading, 32, color, { fontStyle: "bold" }).setOrigin(.5));
		L.add(txt(this, 480, 104, out.text, 18, COLORS.text, {
			align: "center",
			wordWrap: { width: 760 }
		}).setOrigin(.5, 0));
		if (lines.length) L.add(txt(this, 480, 150, lines.join("     "), 15, "#f0c872", {
			align: "center",
			wordWrap: { width: 820 }
		}).setOrigin(.5, 0));
		const next = () => this.scene.start(this.run.mode === "map" ? "Map" : "Combat", { run: this.run });
		if (!offer) {
			L.add(button(this, 480, 460, "Continue", next, 180, 50));
			return;
		}
		L.add(txt(this, 480, 196, "You found a card. Add it to your deck?", 15, COLORS.dim).setOrigin(.5));
		L.add(makeCard(this, 480, 330, CARDS[offer]).setScale(1.05).disableInteractive());
		L.add(button(this, 380, 490, "Take it", () => {
			this.run.addCard(offer);
			next();
		}, 170, 48));
		L.add(button(this, 580, 490, "Leave it", next, 170, 48));
	}
};
// src/scenes/EndScene.ts
var EndScene = class extends Phaser.Scene {
	constructor() {
		super("End");
	}
	create(data) {
		backdrop(this);
		const { run, won } = data;
		music.stop(.5);
		music.sting(won ? "victory" : "defeat");
		txt(this, 480, 170, won ? "Victory" : "Defeated", 56, won ? "#e8c98a" : "#ff7a6b", { fontStyle: "bold" }).setOrigin(.5);
		const line = won ? run.mode === "map" ? `You took the Fortress with ${run.hp}/${run.maxHp} HP.` : `You cleared the gauntlet with ${run.hp}/${run.maxHp} HP.` : run.mode === "map" ? `You fell after ${run.fightIndex} fight${run.fightIndex === 1 ? "" : "s"}.` : `You fell in fight ${run.fightIndex + 1}.`;
		txt(this, 480, 245, line, 20).setOrigin(.5);
		txt(this, 480, 280, `Final deck: ${run.deck.length} cards`, 16, COLORS.dim).setOrigin(.5);
		button(this, 480, 380, "New run", () => this.scene.start("Title"), 180, 52);
	}
};
// src/scenes/HudScene.ts
var X = 26;
var Y = 24;
/**
* Always-on-top overlay: the sound toggle, the "tap for sound" hint, and background loading of the
* music that wasn't needed at boot. Launched once by Boot and never stopped.
*/
var HudScene = class extends Phaser.Scene {
	icon;
	hint;
	constructor() {
		super("Hud");
	}
	create() {
		hiDpi(this);
		music.init(this.game);
		this.icon = this.add.graphics();
		this.draw();
		this.add.zone(X, Y, 40, 40).setInteractive({ useHandCursor: true }).on("pointerup", () => {
			music.toggleMute();
			this.draw();
		});
		this.hint = txt(this, 50, Y, "Tap anywhere for sound", 13, PAPER_CSS, {
			fontStyle: "italic",
			stroke: INK_CSS,
			strokeThickness: 4
		}).setOrigin(0, .5).setVisible(music.locked && !music.muted);
		this.sound.once(Phaser.Sound.Events.UNLOCKED, () => this.hint.setVisible(false));
		for (const k of TRACKS) if (!BOOT_TRACKS.includes(k)) this.load.audio(`music_${k}`, audioUrls(`music_${k}`));
		this.load.start();
	}
	update() {
		this.scene.bringToTop();
	}
	/** A paper speaker on an ink blot; sound waves when on, a cross when muted. */
	draw() {
		const g = this.icon.clear();
		g.fillStyle(INK, .75).fillCircle(X, Y, 17);
		g.fillStyle(PAPER, 1).fillRect(16, 20, 5, 8);
		g.fillTriangle(20, 20, 27, 14, 27, 34).fillTriangle(20, 20, 20, 28, 27, 34);
		g.lineStyle(2, PAPER, 1);
		if (music.muted) g.lineBetween(30, 19, 37, 29).lineBetween(30, 29, 37, 19);
		else {
			g.beginPath().arc(28, Y, 5, -.9, .9).strokePath();
			g.beginPath().arc(28, Y, 10, -.9, .9).strokePath();
		}
	}
};
var REGIONS = [
	"caves",
	"forest",
	"mire"
];
var REGION_INFO = {
	caves: {
		name: "Goblin Caves",
		text: "Goblin tunnels and ruined halls."
	},
	forest: {
		name: "Darkwood",
		text: "Old trees, wolves, webs and bandits."
	},
	mire: {
		name: "The Mire",
		text: "Black water, slime and the drowned dead."
	},
	camp: {
		name: "Grukk's War Camp",
		text: "The warchief and his horde."
	}
};
var HEX_INFO = {
	start: {
		name: "Village",
		text: "Where your journey begins."
	},
	road: {
		name: "Road",
		text: "A quiet stretch of road. Safe."
	},
	wilds: {
		name: "Wilds",
		text: "Untamed country. Something may happen here."
	},
	lair: {
		name: "Lair",
		text: "Monsters. Win to earn a card and gold."
	},
	elite: {
		name: "Elite lair",
		text: "A dangerous foe. Better rewards."
	},
	ruins: {
		name: "Ruins",
		text: "Dark ruins: light a torch to enter safely. The best loot lies here."
	},
	camp: {
		name: "Camp",
		text: "Rest, forage for food or scout ahead."
	},
	town: {
		name: "Town",
		text: "Buy supplies and cards; hire a companion at the tavern."
	},
	shrine: {
		name: "Shrine",
		text: "An old shrine. A blessing, or a test."
	},
	boss: {
		name: "The Fortress",
		text: "Grukk the Warchief waits here with his war drum and his horde."
	}
};
/** Fights by how far east they are: early lairs face one foe, later ones two. */
/** Who you meet in each region: early (first columns) lairs are single foes, later ones are groups. */
var FOES = {
	caves: {
		early: [["goblin"], ["shaman"]],
		late: [
			["goblin", "goblin"],
			["goblin", "shaman"],
			[
				"runt",
				"goblin",
				"runt"
			]
		],
		elite: [["brute"], [
			"goblin",
			"shaman",
			"goblin"
		]]
	},
	forest: {
		early: [
			["wolf"],
			["spider"],
			["archer"]
		],
		late: [
			["spider", "archer"],
			["spider", "spider"],
			["archer", "archer"]
		],
		elite: [["wolf", "wolf"], ["wolf", "spider"]]
	},
	mire: {
		early: [["slime"], ["drowned"]],
		late: [["drowned", "drowned"], ["slime", "goblin"]],
		elite: [["slime", "drowned"], [
			"drowned",
			"runt",
			"drowned"
		]]
	}
};
var BOSS_FOES = [
	"runt",
	"warchief",
	"runt"
];
var HexMap = class {
	hexes = [];
	pos;
	constructor(rng) {
		const pick = (a) => a[Math.floor(rng() * a.length)];
		for (let c = 0; c < 8; c++) {
			this.hexes.push([]);
			for (let r = 0; r < 4; r++) this.hexes[c].push({
				col: c,
				row: r,
				kind: "wilds",
				region: "caves",
				revealed: false,
				done: false
			});
		}
		const startRow = 1 + Math.floor(rng() * 2);
		const bossRow = 1 + Math.floor(rng() * 2);
		this.at(0, startRow).kind = "start";
		this.at(0, startRow).done = true;
		const seeds = [...REGIONS].sort(() => rng() - .5).map((region, i) => ({
			region,
			hex: this.at(1 + i * 2 + Math.floor(rng() * 2), Math.floor(rng() * 4))
		}));
		for (const h of this.all()) h.region = [...seeds].sort((a, b) => this.distance(h, a.hex) - this.distance(h, b.hex))[0].region;
		const boss = this.at(7, bossRow);
		boss.kind = "boss";
		boss.region = "camp";
		boss.foes = BOSS_FOES;
		const road = [];
		let cur = this.at(0, startRow);
		while (cur.col < 7) {
			const ahead = this.neighbors(cur).filter((h) => h.col === cur.col + 1);
			const toward = ahead.sort((a, b) => Math.abs(a.row - bossRow) - Math.abs(b.row - bossRow));
			cur = cur.col >= 5 ? toward[0] : pick(ahead);
			if (cur.kind !== "boss") road.push(cur);
		}
		for (const h of road) h.kind = "road";
		const free = () => this.all().filter((h) => h.kind === "wilds");
		const place = (kind, cols, n, fromRoad = false) => {
			for (let i = 0; i < n; i++) {
				const pool = (fromRoad ? road.filter((h) => h.kind === "road") : free()).filter((h) => cols.includes(h.col));
				if (!pool.length) return;
				const h = pick(pool);
				h.kind = kind;
			}
		};
		place("lair", [2], 1, true);
		place("lair", [4, 5], 1, true);
		place("town", [1, 2], 1);
		place("town", [4, 5], 1);
		place("camp", [2, 3], 1);
		place("camp", [5, 6], 1);
		place("lair", [
			1,
			2,
			3
		], 3);
		place("lair", [
			3,
			4,
			5,
			6
		], 3);
		place("elite", [
			4,
			5,
			6
		], 2);
		place("ruins", [
			2,
			3,
			4,
			5
		], 2);
		place("shrine", [
			1,
			2,
			3,
			4,
			5
		], 2);
		for (const h of this.all()) {
			if (h.region === "camp") continue;
			const f = FOES[h.region];
			if (h.kind === "lair") h.foes = pick(h.col <= 3 ? f.early : f.late);
			if (h.kind === "elite") h.foes = pick(f.elite);
			if (h.kind === "ruins") h.foes = pick(f.late);
		}
		this.pos = {
			col: 0,
			row: startRow
		};
		this.reveal(this.here, 1);
		boss.revealed = true;
	}
	at(col, row) {
		return this.hexes[col][row];
	}
	get here() {
		return this.at(this.pos.col, this.pos.row);
	}
	all() {
		return this.hexes.flat();
	}
	/** The up-to-six hexes touching this one (odd-q layout). */
	neighbors(h) {
		return (h.col % 2 === 1 ? [
			[0, -1],
			[0, 1],
			[-1, 0],
			[-1, 1],
			[1, 0],
			[1, 1]
		] : [
			[0, -1],
			[0, 1],
			[-1, -1],
			[-1, 0],
			[1, -1],
			[1, 0]
		]).map(([dc, dr]) => ({
			col: h.col + dc,
			row: h.row + dr
		})).filter((p) => p.col >= 0 && p.col < 8 && p.row >= 0 && p.row < 4).map((p) => this.at(p.col, p.row));
	}
	/** Lift the fog within `radius` steps of a hex. */
	reveal(h, radius) {
		let ring = [h];
		h.revealed = true;
		for (let i = 0; i < radius; i++) {
			const next = [];
			for (const x of ring) for (const n of this.neighbors(x)) if (!n.revealed) {
				n.revealed = true;
				next.push(n);
			}
			ring = ring.concat(next);
		}
	}
	canMove(to) {
		return this.neighbors(this.here).includes(to);
	}
	/** Steps along the shortest path between two hexes (ignoring what's on them). */
	distance(a, b) {
		const seen = /* @__PURE__ */ new Set([a]);
		let frontier = [a];
		for (let d = 0; frontier.length; d++) {
			if (frontier.includes(b)) return d;
			const next = [];
			for (const h of frontier) for (const n of this.neighbors(h)) if (!seen.has(n)) {
				seen.add(n);
				next.push(n);
			}
			frontier = next;
		}
		return 1e400;
	}
	moveTo(to) {
		this.pos = {
			col: to.col,
			row: to.row
		};
		this.reveal(to, 1);
	}
};
// src/game/classes.ts
var CLASSES = {
	fighter: {
		id: "fighter",
		name: "The Fighter",
		tagline: "The protector",
		blurb: "Earns Grit every time he is hit, then spends it on crushing finishers. Builds: Iron Wall, Battle Scars or Bodyguard.",
		hp: 60,
		aspect: "might",
		starter: FIGHTER_STARTER,
		rewards: FIGHTER_REWARDS,
		startsWithCompanion: false,
		art: "fighter"
	},
	warlord: {
		id: "warlord",
		name: "The Warlord",
		tagline: "The commander",
		blurb: "His Inspiration powers up every companion action; starts with a companion. Builds: Command, Banner or Tactics.",
		hp: 56,
		aspect: "wits",
		starter: WARLORD_STARTER,
		rewards: WARLORD_REWARDS,
		startsWithCompanion: true,
		art: "warlord",
		startStatuses: { banner: 1 }
	},
	paladin: {
		id: "paladin",
		name: "The Paladin",
		tagline: "The oath-bound",
		blurb: "Swears oaths: keep them to grow Radiance, which powers his Smites, shields and healing. Builds: Smite, Sanctuary or Martyr.",
		hp: 64,
		aspect: "presence",
		starter: PALADIN_STARTER,
		rewards: PALADIN_REWARDS,
		startsWithCompanion: false,
		art: "paladin",
		startStatuses: { radiance: 1 }
	}
};
var CLASS_ORDER = [
	"fighter",
	"warlord",
	"paladin"
];
// src/game/encounters.ts
var ENCOUNTERS = [
	{
		id: "ropeBridge",
		title: "The Rope Bridge",
		text: "A frayed rope bridge sways over a deep gorge. Half the planks are missing.",
		options: [
			{
				label: "Cross carefully",
				check: {
					aspect: "finesse",
					target: 2
				},
				success: { text: "You pick your way across, plank by plank." },
				great: {
					text: "You cross with ease, and spot a pack snagged on the far side.",
					rations: 2
				},
				fail: {
					text: "A plank snaps. You catch the rope, but slam into the cliff.",
					hp: -7
				}
			},
			{
				label: "Climb down and up the other side",
				check: {
					aspect: "might",
					target: 3
				},
				success: { text: "Hard going, but your arms hold." },
				fail: {
					text: "You slip on the way down and lose supplies in the river.",
					hp: -4,
					rations: -1
				}
			},
			{
				label: "Take the long way around",
				cost: { rations: 2 },
				success: { text: "It takes a full day, but you arrive safely." }
			}
		]
	},
	{
		id: "goblinToll",
		title: "Goblin Toll",
		text: "Three goblins have built a crooked gate across the road. \"Toll!\" squeaks the smallest.",
		options: [
			{
				label: "Intimidate them",
				check: {
					aspect: "might",
					target: 3
				},
				success: {
					text: "They flee, leaving their stash behind.",
					rations: 2
				},
				great: {
					text: "They flee in terror, dropping their stash and a stolen trinket.",
					rations: 2,
					card: "common"
				},
				fail: {
					text: "They laugh, then jump you. You drive them off, bruised.",
					hp: -8
				}
			},
			{
				label: "Talk your way through",
				check: {
					aspect: "presence",
					target: 1
				},
				success: {
					text: "You convince them you are the toll inspector. They hand over a torch.",
					torches: 1
				},
				fail: {
					text: "They see through you and demand double.",
					rations: -2
				}
			},
			{
				label: "Pay the toll",
				cost: { rations: 2 },
				success: { text: "They let you pass, giggling." }
			}
		]
	},
	{
		id: "shrine",
		title: "Collapsed Shrine",
		text: "Moss-covered stones ring a broken altar. Faded runes glow faintly at dusk.",
		options: [
			{
				label: "Read the runes",
				check: {
					aspect: "wits",
					target: 1
				},
				success: {
					text: "The runes teach you an old technique.",
					card: "uncommon"
				},
				fail: {
					text: "The words twist in your mind. Something follows you out.",
					curse: 1
				}
			},
			{
				label: "Pray at the altar",
				check: {
					aspect: "presence",
					target: 1
				},
				success: {
					text: "Warmth washes over you.",
					hp: 12
				},
				fail: { text: "Nothing answers." }
			},
			{
				label: "Leave it be",
				success: { text: "Some things are best left alone." }
			}
		]
	},
	{
		id: "woundedTraveller",
		title: "A Wounded Traveller",
		text: "A pedlar lies by the road, clutching a bleeding leg.",
		options: [
			{
				label: "Tend the wound",
				check: {
					aspect: "wits",
					target: 1
				},
				success: {
					text: "You bind it well. Grateful, he gives you something from his pack.",
					card: "common"
				},
				fail: {
					text: "You do your best. He thanks you, but it cost you a meal.",
					rations: -1
				}
			},
			{
				label: "Share your food",
				cost: { rations: 1 },
				success: {
					text: "He presses a torch and a battered card into your hands.",
					torches: 1,
					card: "common"
				}
			},
			{
				label: "Walk on",
				success: { text: "You avoid his eyes as you pass." }
			}
		]
	},
	{
		id: "darkCave",
		title: "The Dark Cave",
		text: "A cave mouth breathes cold air. Old bones and the glint of coins lie just inside.",
		options: [
			{
				label: "Explore with a torch",
				cost: { torches: 1 },
				check: {
					aspect: "finesse",
					target: 1
				},
				success: {
					text: "You find a dead adventurer's gear.",
					card: "common",
					rations: 1
				},
				great: {
					text: "A forgotten cache! Food and a fine technique.",
					card: "uncommon",
					rations: 2
				},
				fail: {
					text: "Something with too many legs bites you.",
					hp: -6
				}
			},
			{
				label: "Feel your way in the dark",
				check: {
					aspect: "finesse",
					target: 3
				},
				success: {
					text: "Somehow you find the gear without light.",
					card: "common",
					rations: 1
				},
				fail: {
					text: "You stumble into something that should not be there.",
					hp: -6,
					curse: 1
				}
			},
			{
				label: "Leave",
				success: { text: "You leave the cave to its bones." }
			}
		]
	},
	{
		id: "lockedChest",
		title: "A Locked Chest",
		text: "An iron-banded chest sits in the ruins of a burned wagon.",
		options: [
			{
				label: "Pick the lock",
				check: {
					aspect: "finesse",
					target: 2
				},
				success: {
					text: "Click. Inside: a scroll and a torch.",
					card: "common",
					torches: 1
				},
				great: {
					text: "Click. Inside: a rare scroll, a torch and dried meat.",
					card: "uncommon",
					torches: 1,
					rations: 1
				},
				fail: {
					text: "A needle trap. Your hand throbs.",
					hp: -5
				}
			},
			{
				label: "Smash it open",
				check: {
					aspect: "might",
					target: 3
				},
				success: {
					text: "The lid gives way. Most of it is crushed, but the food survived.",
					rations: 2
				},
				fail: {
					text: "The chest wins. Your shoulder aches.",
					hp: -3
				}
			},
			{
				label: "Leave it",
				success: { text: "Probably trapped anyway." }
			}
		]
	},
	{
		id: "banditCamp",
		title: "Bandits Ahead",
		text: "Smoke rises from a bandit camp right beside the road. They have not seen you yet.",
		options: [
			{
				label: "Sneak past",
				check: {
					aspect: "finesse",
					target: 2
				},
				success: { text: "You slip by unseen." },
				fail: {
					text: "A sentry spots you. You escape with an arrow in the arm.",
					hp: -8
				}
			},
			{
				label: "Raid the camp",
				check: {
					aspect: "might",
					target: 4
				},
				success: {
					text: "You catch them napping and take their supplies.",
					rations: 3,
					card: "common"
				},
				fail: {
					text: "They were not napping.",
					hp: -12
				}
			},
			{
				label: "Detour through the hills",
				cost: { rations: 2 },
				success: { text: "A long, safe walk." }
			}
		]
	},
	{
		id: "boar",
		title: "An Angry Boar",
		text: "A huge boar paws the ground in the middle of the path.",
		options: [
			{
				label: "Calm it",
				check: {
					aspect: "presence",
					target: 1
				},
				success: {
					text: "It snorts and wanders off. You find truffles where it was digging.",
					rations: 1
				},
				fail: {
					text: "It charges.",
					hp: -6
				}
			},
			{
				label: "Wrestle it",
				check: {
					aspect: "might",
					target: 3
				},
				success: {
					text: "Dinner!",
					rations: 3
				},
				fail: {
					text: "The boar wins this round.",
					hp: -8
				}
			},
			{
				label: "Wait it out",
				cost: { rations: 1 },
				success: { text: "Eventually it gets bored." }
			}
		]
	},
	{
		id: "hermit",
		title: "The Hermit's Riddle",
		text: "A hermit blocks a hidden spring. \"Answer my riddle and drink. Fail, and carry my curse.\"",
		options: [{
			label: "Answer the riddle",
			check: {
				aspect: "wits",
				target: 2
			},
			success: {
				text: "\"Hmph. Correct.\" The spring's water restores you.",
				hp: 10,
				card: "uncommon"
			},
			fail: {
				text: "\"Wrong!\" She cackles as a chill settles in your bones.",
				curse: 1
			}
		}, {
			label: "Decline politely",
			success: { text: "\"Coward,\" she mutters." }
		}]
	},
	{
		id: "hauntedCamp",
		title: "The Haunted Campsite",
		text: "A perfect campsite, with dry wood and a clear stream. The locals say no one wakes up here.",
		options: [
			{
				label: "Rest here anyway",
				check: {
					aspect: "presence",
					target: 2
				},
				success: {
					text: "You steel your nerves and sleep soundly.",
					hp: 15
				},
				fail: {
					text: "Whispers all night. You wake exhausted, and not alone.",
					curse: 1
				}
			},
			{
				label: "Keep walking",
				cost: { rations: 1 },
				success: { text: "You push on through the night." }
			},
			{
				label: "Keep walking, hungry",
				success: {
					text: "You push on through the night with an empty belly.",
					hp: -4
				}
			}
		]
	},
	{
		id: "ford",
		title: "Flooded Ford",
		text: "Spring rains have swollen the river. The ford is waist-deep and fast.",
		options: [
			{
				label: "Wade across",
				check: {
					aspect: "might",
					target: 2
				},
				success: { text: "You plant your feet and push through." },
				fail: {
					text: "The current takes your pack.",
					rations: -2
				}
			},
			{
				label: "Find stepping stones",
				check: {
					aspect: "wits",
					target: 1
				},
				success: {
					text: "You find a dry path, and a fish trap someone left behind.",
					rations: 1
				},
				fail: {
					text: "You slip on a mossy rock.",
					hp: -4
				}
			},
			{
				label: "Detour upstream",
				cost: { rations: 1 },
				success: { text: "A bridge, half a day away." }
			}
		]
	},
	{
		id: "stuckWagon",
		title: "The Stuck Wagon",
		text: "A merchant's wagon is stuck axle-deep in mud. \"Help me, friend, and I'll make it worth your while!\"",
		options: [
			{
				label: "Push it out",
				check: {
					aspect: "might",
					target: 3
				},
				success: {
					text: "With a heave, it rolls free. The merchant lets you pick from his wares.",
					card: "common"
				},
				great: {
					text: "It flies free. Delighted, the merchant gives you his best.",
					card: "uncommon"
				},
				fail: {
					text: "You strain something.",
					hp: -4
				}
			},
			{
				label: "Trade with him",
				cost: { rations: 1 },
				success: {
					text: "He swaps a technique for your food.",
					card: "common"
				}
			},
			{
				label: "Walk on",
				success: { text: "You leave him to his mud." }
			}
		]
	},
	{
		id: "wrenTracks",
		title: "Fresh Tracks",
		companion: "archer",
		text: "Wren kneels by the path. \"Deer. A big one, and not long ago. I can track it.\"",
		options: [{
			label: "Go hunting with Wren",
			check: {
				aspect: "finesse",
				target: 2
			},
			success: {
				text: "Wren drops it with one arrow. You eat well tonight.",
				rations: 3
			},
			fail: {
				text: "You lose the trail in a thorny thicket.",
				rations: -1,
				companionHp: -3
			}
		}, {
			label: "No time",
			success: { text: "Wren sighs and shoulders her bow." }
		}]
	},
	{
		id: "aldoVillage",
		title: "The Sick Village",
		companion: "cleric",
		text: "A village with a fever. Aldo stops at the gate. \"These people need help. Let me try.\"",
		options: [{
			label: "Let Aldo tend the sick",
			check: {
				aspect: "presence",
				target: 2
			},
			success: {
				text: "The fever breaks. The elders bless your party.",
				maxHp: 5,
				companionMaxHp: 5
			},
			fail: {
				text: "Aldo works through the night and catches the fever himself.",
				companionHp: -8
			}
		}, {
			label: "We can't risk it",
			success: { text: "Aldo is quiet for a long while." }
		}]
	},
	{
		id: "korgaRival",
		title: "An Old Rival",
		companion: "merc",
		text: "A scarred orc steps onto the road. \"Korga. You still owe me a rematch.\"",
		options: [{
			label: "Let Korga fight",
			check: {
				aspect: "might",
				target: 3
			},
			success: {
				text: "Korga wins, and the rival gives up his trophy, a technique he swore by.",
				card: "uncommon",
				companionMaxHp: 5
			},
			fail: {
				text: "Korga loses, badly, and limps along in silence.",
				companionHp: -10
			}
		}, {
			label: "Talk them down",
			check: {
				aspect: "presence",
				target: 2
			},
			success: {
				text: "They share a drink instead and part as friends.",
				rations: 1
			},
			fail: { text: "Nobody is happy. Korga sulks." }
		}]
	}
];
// src/game/run.ts
var FIGHTER_HP = CLASSES.fighter.hp;
/** Fraction of max HP restored after each won fight (stand-in for camps until the hex map exists). */
var POST_FIGHT_HEAL = .15;
/** Recruit offers appear after these fights (0-based index of the fight just won). Stand-in for map recruiting. */
var RECRUIT_AFTER = [0, 2];
/** Chance one of the three card rewards is a rare (after elites and the boss: higher). */
var RARE_CHANCE = .12;
var RARE_CHANCE_ELITE = .6;
/** Fraction of max HP a camp's rest restores (hero and companions). */
var CAMP_HEAL = .4;
var PRICES = {
	ration: 8,
	torch: 12,
	common: 35,
	uncommon: 55,
	remove: 50
};
/** Everything that persists across fights within one run. */
var Run = class {
	seed;
	rng;
	cls;
	deck = [];
	/** What the fight just won was (for its rewards). */
	lastFightKind = null;
	party = [];
	hp = FIGHTER_HP;
	maxHp = FIGHTER_HP;
	fightIndex = 0;
	rations = 8;
	torches = 1;
	seenEncounters = [];
	gold = 25;
	/** 'map': the hex-map run. 'gauntlet': the old five fights in a row (kept for tests and the sim). */
	mode;
	map;
	/** The fight about to start (set when stepping onto a lair, elite, ruins ambush or the boss). */
	pendingFight = null;
	towns = /* @__PURE__ */ new Map();
	nextUid = 1;
	constructor(seed, classId = "fighter", mode = "map") {
		this.seed = seed;
		this.rng = makeRng(seed);
		this.mode = mode;
		this.map = new HexMap(makeRng(seed * 7 + 1));
		this.cls = CLASSES[classId];
		this.hp = this.maxHp = this.cls.hp;
		this.cls.starter.forEach((id) => this.addCard(id));
		this.pendingRecruit = this.cls.startsWithCompanion;
	}
	addCard(id) {
		this.deck.push({
			uid: this.nextUid++,
			def: CARDS[id]
		});
	}
	get isFinalFight() {
		if (this.mode === "map") return this.pendingFight?.kind === "boss";
		return this.fightIndex >= GAUNTLET.length - 1;
	}
	startFight() {
		const ids = this.mode === "map" && this.pendingFight ? this.pendingFight.foes : GAUNTLET[Math.min(this.fightIndex, GAUNTLET.length - 1)];
		return new Combat({
			rng: this.rng,
			deck: this.deck,
			hp: this.hp,
			maxHp: this.maxHp,
			enemies: ids.map((id) => ENEMIES[id]),
			party: this.party.map((m) => ({ ...m })),
			heroName: this.cls.name.replace(/^The /, ""),
			heroStatuses: this.cls.startStatuses,
			grit: this.cls.id === "fighter"
		});
	}
	/** Call after a won fight: carries HP over and applies the post-fight heal. Returns hero HP healed. */
	finishFight(combat) {
		const before = combat.player.hp;
		const heal = (hp, max) => Math.min(max, hp + Math.ceil(max * POST_FIGHT_HEAL));
		this.hp = heal(before, this.maxHp);
		for (const m of this.party) {
			const c = combat.companion(m.id);
			m.hp = c.hp > 0 ? heal(c.hp, m.maxHp) : Math.ceil(m.maxHp / 3);
		}
		const justWon = this.fightIndex;
		this.fightIndex++;
		if (this.mode === "gauntlet") this.pendingRecruit = RECRUIT_AFTER.includes(justWon) && this.party.length < 2;
		else {
			const kind = this.pendingFight?.kind;
			this.lastFightKind = kind ?? null;
			this.lastGold = kind === "elite" ? 30 + Math.floor(this.rng() * 11) : kind === "lair" ? 12 + Math.floor(this.rng() * 7) : 0;
			this.gold += this.lastGold;
			this.map.here.done = true;
			this.pendingFight = null;
		}
		return this.hp - before;
	}
	/** Gold earned by the last won fight (for the reward screen). */
	lastGold = 0;
	/** Ruins treasure still to collect after an ambush. */
	pendingLoot = false;
	/**
	* Step onto a neighbouring hex: eats a ration (or HP if out). Returns what happens there.
	* 'fight' means pendingFight is set and the fight should start.
	*/
	move(to) {
		let starved = 0;
		if (this.rations > 0) this.rations--;
		else {
			starved = Math.min(3, this.hp - 1);
			this.hp -= starved;
		}
		this.map.moveTo(to);
		if (to.done) return {
			starved,
			event: "none"
		};
		switch (to.kind) {
			case "lair":
			case "elite":
				this.pendingFight = {
					foes: to.foes,
					kind: to.kind
				};
				return {
					starved,
					event: "fight"
				};
			case "boss":
				this.pendingFight = {
					foes: to.foes,
					kind: "boss"
				};
				return {
					starved,
					event: "boss"
				};
			case "shrine":
				to.done = true;
				return {
					starved,
					event: "encounter"
				};
			case "wilds": {
				to.done = true;
				const roll = this.rng();
				if (roll < .55) return {
					starved,
					event: "encounter"
				};
				if (roll < .8) {
					if (this.rng() < .5) {
						this.rations++;
						return {
							starved,
							event: "find",
							find: "You find wild berries: +1 ration."
						};
					}
					this.gold += 10;
					return {
						starved,
						event: "find",
						find: "You find a dropped purse: +10 gold."
					};
				}
				return {
					starved,
					event: "none"
				};
			}
			case "camp": return {
				starved,
				event: "camp"
			};
			case "town": return {
				starved,
				event: "town"
			};
			case "ruins": return {
				starved,
				event: "ruins"
			};
			default: return {
				starved,
				event: "none"
			};
		}
	}
	/** Camp: pick one. The camp is used up afterwards. */
	campRest() {
		const before = this.hp;
		this.hp = Math.min(this.maxHp, this.hp + Math.ceil(this.maxHp * CAMP_HEAL));
		for (const m of this.party) m.hp = Math.min(m.maxHp, Math.max(m.hp, 0) + Math.ceil(m.maxHp * CAMP_HEAL));
		this.map.here.done = true;
		return this.hp - before;
	}
	campForage() {
		this.rations += 2;
		this.map.here.done = true;
		return 2;
	}
	campScout() {
		this.map.reveal(this.map.here, 2);
		this.map.here.done = true;
	}
	/** Ruins: light a torch to explore safely, or go in blind and risk an ambush. Returns true if ambushed. */
	enterRuins(torch) {
		if (torch && this.torches > 0) {
			this.torches--;
			return false;
		}
		if (this.rng() < .6) {
			this.pendingFight = {
				foes: this.map.here.foes,
				kind: "ruins"
			};
			return true;
		}
		return false;
	}
	/** The treasure at the end of the ruins. Returns the gold found and a card to offer. */
	lootRuins() {
		const gold = 30 + Math.floor(this.rng() * 11);
		this.gold += gold;
		this.map.here.done = true;
		const pool = this.cls.rewards.filter((id) => CARDS[id].rarity === "uncommon");
		return {
			gold,
			offer: pool[Math.floor(this.rng() * pool.length)]
		};
	}
	/** The town at the current hex (its stock is rolled once, the first visit). */
	town() {
		const h = this.map.here;
		let t = this.towns.get(h);
		if (!t) {
			t = {
				cards: pickN(this.rng, this.cls.rewards, 3).map((id) => ({
					id,
					price: CARDS[id].rarity === "uncommon" ? PRICES.uncommon : PRICES.common,
					sold: false
				})),
				removeUsed: false,
				recruit: this.party.length < 2 ? this.recruitChoices(1)[0] ?? null : null
			};
			this.towns.set(h, t);
		}
		return t;
	}
	buy(what) {
		const price = PRICES[what];
		if (this.gold < price) return false;
		this.gold -= price;
		if (what === "ration") this.rations++;
		else this.torches++;
		return true;
	}
	buyCard(i) {
		const c = this.town().cards[i];
		if (!c || c.sold || this.gold < c.price) return false;
		this.gold -= c.price;
		c.sold = true;
		this.addCard(c.id);
		return true;
	}
	/** Pay to remove a card from the deck (once per town). */
	removeCard(uid) {
		const t = this.town();
		if (t.removeUsed || this.gold < PRICES.remove) return false;
		const i = this.deck.findIndex((c) => c.uid === uid);
		if (i < 0) return false;
		this.gold -= PRICES.remove;
		this.deck.splice(i, 1);
		t.removeUsed = true;
		return true;
	}
	hireFromTavern() {
		const t = this.town();
		if (!t.recruit || this.party.length >= 2) return false;
		this.recruit(t.recruit);
		t.recruit = null;
		return true;
	}
	/** True right after a fight that offers a recruit. */
	pendingRecruit = false;
	recruitChoices(n = 2) {
		const available = ALL_COMPANIONS.filter((id) => !this.party.some((m) => m.id === id));
		return pickN(this.rng, available, n);
	}
	recruit(id) {
		const def = COMPANIONS[id];
		this.party.push({
			id,
			hp: def.hp,
			maxHp: def.hp
		});
		def.orders.forEach((o) => this.addCard(o));
		this.pendingRecruit = false;
	}
	rewardChoices(n = 3) {
		const picks = pickN(this.rng, this.cls.rewards, n);
		const rares = rarePool(this.cls.id).filter((id) => !this.deck.some((c) => c.def.id === id && CARDS[id].type === "power"));
		const chance = this.lastFightKind === "elite" || this.lastFightKind === "boss" ? RARE_CHANCE_ELITE : RARE_CHANCE;
		if (rares.length && this.rng() < chance) picks[Math.floor(this.rng() * picks.length)] = rares[Math.floor(this.rng() * rares.length)];
		return picks;
	}
	eatRation() {
		if (this.rations <= 0 || this.hp >= this.maxHp) return 0;
		this.rations--;
		const before = this.hp;
		this.hp = Math.min(this.maxHp, this.hp + 8);
		return this.hp - before;
	}
	canAfford(o) {
		return (o.cost?.rations ?? 0) <= this.rations && (o.cost?.torches ?? 0) <= this.torches;
	}
	companionStanding(id) {
		return this.party.some((m) => m.id === id && m.hp > 0);
	}
	/** Pick an unseen encounter. Companion encounters are favoured when available. */
	nextEncounter() {
		const fresh = ENCOUNTERS.filter((e) => !this.seenEncounters.includes(e.id) && (!e.companion || this.companionStanding(e.companion)));
		const special = fresh.filter((e) => e.companion);
		const pool = special.length && this.rng() < .5 ? special : fresh.length ? fresh : ENCOUNTERS.filter((e) => !e.companion);
		const e = pool[Math.floor(this.rng() * pool.length)];
		this.seenEncounters.push(e.id);
		return e;
	}
	/** +1 for each standing companion whose check bonus matches. */
	checkBonuses(aspect) {
		return this.party.filter((m) => m.hp > 0 && COMPANIONS[m.id].checkBonus === aspect).map((m) => ({
			source: COMPANIONS[m.id].name,
			amount: 1
		}));
	}
	startCheck(aspect, target) {
		return new SkillCheck(this.rng, this.deck, aspect, target, this.checkBonuses(aspect));
	}
	/** Odds of passing with free flips only (uses a separate RNG so it doesn't disturb the run). */
	odds(aspect, target) {
		const bonus = this.checkBonuses(aspect).reduce((s, b) => s + b.amount, 0);
		return passChance(makeRng(this.seed ^ this.deck.length ^ target), this.deck, aspect, target, bonus);
	}
	payCost(o) {
		this.rations -= o.cost?.rations ?? 0;
		this.torches -= o.cost?.torches ?? 0;
	}
	/**
	* Apply an outcome. Returns human-readable change lines and, if the outcome offers a card,
	* the card the player may take (call addCard to accept).
	*/
	applyOutcome(o, companion) {
		const lines = [];
		const sign = (n) => n > 0 ? `+${n}` : `${n}`;
		if (o.maxHp) {
			this.maxHp += o.maxHp;
			this.hp += o.maxHp;
			lines.push(`${sign(o.maxHp)} max HP`);
		}
		if (o.hp) {
			const before = this.hp;
			this.hp = Math.max(1, Math.min(this.maxHp, this.hp + o.hp));
			lines.push(`${sign(this.hp - before)} HP (now ${this.hp}/${this.maxHp})`);
		}
		if (o.rations) {
			const before = this.rations;
			this.rations = Math.max(0, this.rations + o.rations);
			if (this.rations !== before) lines.push(`${sign(this.rations - before)} ration${Math.abs(this.rations - before) > 1 ? "s" : ""}`);
		}
		if (o.torches) {
			this.torches = Math.max(0, this.torches + o.torches);
			lines.push(`${sign(o.torches)} torch${Math.abs(o.torches) > 1 ? "es" : ""}`);
		}
		if (o.curse) {
			for (let i = 0; i < o.curse; i++) this.addCard("dread");
			lines.push(`Gained ${o.curse} Dread curse (added to your deck)`);
		}
		const m = companion && this.party.find((p) => p.id === companion);
		if (m && (o.companionMaxHp || o.companionHp)) {
			const name = COMPANIONS[m.id].name;
			if (o.companionMaxHp) {
				m.maxHp += o.companionMaxHp;
				m.hp += o.companionMaxHp;
				lines.push(`${name} ${sign(o.companionMaxHp)} max HP`);
			}
			if (o.companionHp) {
				m.hp = Math.max(1, Math.min(m.maxHp, m.hp + o.companionHp));
				lines.push(`${name} ${sign(o.companionHp)} HP`);
			}
		}
		let offer;
		if (o.card) {
			const pool = this.cls.rewards.filter((id) => o.card === "uncommon" ? CARDS[id].rarity === "uncommon" : true);
			offer = pool[Math.floor(this.rng() * pool.length)];
		}
		return {
			lines,
			offer
		};
	}
};
// src/ui/deckView.ts
/**
* Full-screen view of the run's deck. With `onPick`, tapping a card picks it (e.g. to remove it);
* otherwise it's just for looking. Returns the overlay container.
*/
function deckOverlay(scene, run, title, onPick, onClose) {
	const c = scene.add.container(0, 0).setDepth(90);
	const veil = scene.add.rectangle(480, 270, 960, 540, 986380, .88).setInteractive();
	c.add(veil);
	c.add(disp(scene, 480, 26, title, 26, PAPER_CSS).setOrigin(.5));
	const sorted = [...run.deck].sort((a, b) => a.def.name.localeCompare(b.def.name));
	const scale = sorted.length > 18 ? .5 : .56;
	const cw = 132 * scale + 8;
	const ch = 186 * scale + 8;
	const perRow = Math.floor(920 / cw);
	const x0 = 480 - Math.min(perRow, sorted.length) * cw / 2 + cw / 2;
	sorted.forEach((card, i) => {
		const v = makeCard(scene, x0 + i % perRow * cw, 60 + ch / 2 + Math.floor(i / perRow) * ch, card.def).setScale(scale);
		if (onPick) {
			v.on("pointerover", () => v.setScale(scale * 1.08));
			v.on("pointerout", () => v.setScale(scale));
			v.on("pointerup", () => {
				c.destroy(true);
				onPick(card);
			});
		} else v.disableInteractive();
		c.add(v);
	});
	c.add(txt(scene, 480, 482, onPick ? "Tap a card to choose it." : `${run.deck.length} cards`, 13, PAPER_CSS, { fontStyle: "italic" }).setOrigin(.5));
	c.add(button(scene, 480, 514, onPick ? "Cancel" : "Close", () => {
		c.destroy(true);
		onClose?.();
	}, 140, 40));
	return c;
}
// src/scenes/MapScene.ts
/** A light wash over revealed hexes so you can see the regions. */
var REGION_TINT = {
	caves: 0xddd3ea,
	forest: 0xc8e0a4,
	mire: 0xa6c9dc,
	camp: 0xf0c49e
};
var S = 60;
var HH = Math.sqrt(3) * S;
var X0 = 105 + S;
var Y0 = 58 + HH / 2;
var INDIGO = 2765648;
var INDIGO_CSS = "#2a3350";
var PARCH = 0xe8ddc4;
function hexCenter(col, row) {
	return {
		x: X0 + col * 1.5 * S,
		y: Y0 + row * HH + (col % 2 ? HH / 2 : 0)
	};
}
/** The Act map: tap a neighbouring hex to travel there. */
var MapScene = class extends Phaser.Scene {
	run;
	layer;
	overlay = null;
	hero;
	busy = false;
	constructor() {
		super("Map");
	}
	create(data) {
		this.run = data.run;
		this.busy = false;
		this.overlay = null;
		hiDpi(this);
		music.play("explore");
		this.drawParchment();
		this.layer = this.add.container(0, 0);
		this.hero = this.add.image(0, 0, this.run.cls.art).setOrigin(.5, .92).setDepth(20);
		this.hero.setScale(70 / this.hero.height);
		this.placeHero();
		this.render();
		if (this.run.pendingLoot) this.showLoot();
	}
	drawParchment() {
		if (this.textures.exists("worldmap")) {
			this.add.image(480, 270, "worldmap").setDisplaySize(960, 540);
			return;
		}
		if (this.textures.exists("parchment")) {
			this.add.image(480, 270, "parchment").setDisplaySize(960, 540);
			return;
		}
		const g = this.add.graphics();
		g.fillStyle(PARCH, 1).fillRect(0, 0, 960, 540);
		const rnd = new Phaser.Math.RandomDataGenerator(["parch"]);
		for (let i = 0; i < 260; i++) {
			g.lineStyle(1, INDIGO, rnd.realInRange(.04, .1));
			const x = rnd.between(0, 960), y = rnd.between(0, 540), l = rnd.between(10, 40);
			g.lineBetween(x, y, x + l, y + rnd.between(-6, 6));
		}
		g.fillStyle(INDIGO, .18).fillRect(0, 0, 960, 8).fillRect(0, 532, 960, 8);
	}
	hexPoly(x, y, r = 58) {
		const pts = [];
		for (let i = 0; i < 6; i++) {
			const a = Math.PI / 3 * i;
			pts.push(x + r * Math.cos(a), y + r * Math.sin(a));
		}
		return new Phaser.Geom.Polygon(pts);
	}
	render() {
		const L = this.layer;
		L.removeAll(true);
		const map = this.run.map;
		const near = new Set(map.neighbors(map.here));
		for (const h of map.all()) {
			const { x, y } = hexCenter(h.col, h.row);
			const spent = h.done && h.kind !== "town" && h.kind !== "start";
			const tile = piece(this, !h.revealed ? "hex_fog" : spent ? "hex_done" : "hex_open", x, y);
			if (h.revealed) tile.setTint(REGION_TINT[h.region]);
			L.add(tile);
			if (h.revealed) L.add(piece(this, `mapic_${h.kind}`, x, y - 2, .82).setAlpha(spent ? .35 : 1));
			if (h === map.here) L.add(piece(this, "hex_here", x, y));
			if (near.has(h) && !this.busy) {
				const ring = piece(this, "hex_reach", x, y);
				this.tweens.add({
					targets: ring,
					alpha: .55,
					duration: 700,
					yoyo: true,
					repeat: -1,
					ease: "Sine.easeInOut"
				});
				L.add(ring);
			}
			const zone = this.add.zone(x, y, S * 1.6, HH * .9).setInteractive({ useHandCursor: near.has(h) });
			zone.on("pointerup", () => this.onHex(h));
			L.add(zone);
		}
		this.drawHud();
	}
	drawHud() {
		const r = this.run;
		const L = this.layer;
		const g = this.add.graphics();
		g.fillStyle(INK, .92).fillRect(0, 0, 960, 46);
		L.add(g);
		const party = r.party.map((m) => `${COMPANIONS[m.id].name} ${Math.max(0, m.hp)}/${m.maxHp}`).join(" · ");
		L.add(disp(this, 100, 8, `${r.cls.name.replace(/^The /, "")} ${r.hp}/${r.maxHp}`, 20, PAPER_CSS));
		L.add(txt(this, 100, 30, party || "No companions yet: hire one in a town", 11.5, "#cfc6b4", { fontStyle: "italic" }));
		L.add(txt(this, 520, 14, `Rations ${r.rations}   ·   Torches ${r.torches}   ·   Gold ${r.gold}`, 15, PAPER_CSS));
		const deck = button(this, 900, 23, `Deck ${r.deck.length}`, () => {
			if (!this.overlay) this.overlay = deckOverlay(this, r, "Your deck", void 0, () => this.overlay = null);
		}, 96, 34);
		L.add(deck);
	}
	placeHero() {
		const p = hexCenter(this.run.map.pos.col, this.run.map.pos.row);
		this.hero.setPosition(p.x, p.y + 26);
	}
	onHex(h) {
		if (this.busy || this.overlay) return;
		const map = this.run.map;
		const info = HEX_INFO[h.kind];
		if (!h.revealed) return this.note(h, [{ text: "Unexplored. Travel next to it to see what lies there." }], "Fog");
		const rows = [{ text: h.done && h.kind !== "town" ? "Already explored." : info.text }];
		rows.push({
			term: REGION_INFO[h.region].name,
			text: REGION_INFO[h.region].text
		});
		if (h.foes && !h.done && h.kind !== "ruins") rows.push({
			term: "Foes",
			text: h.foes.map((id) => ENEMIES[id].name).join(", ")
		});
		if (!map.canMove(h)) return this.note(h, rows, info.name);
		rows.push({
			term: "Travel",
			text: this.run.rations > 0 ? "Costs 1 ration." : `No rations left: costs HP instead.`
		});
		this.note(h, rows, info.name, () => this.travel(h));
	}
	/** A note beside a hex, with an optional Travel button. Tap elsewhere to close. */
	note(h, rows, title, travel) {
		this.closeOverlay();
		const { x, y } = hexCenter(h.col, h.row);
		const c = this.add.container(0, 0).setDepth(70);
		const veil = this.add.rectangle(480, 270, 960, 540, 0, .01).setInteractive();
		veil.on("pointerup", () => this.closeOverlay());
		const panel = notePanel(this, x > 480 ? x - S - 236 : x + S + 6, y - 50, rows, 230, title);
		c.add([veil, panel]);
		if (travel) {
			const need = panel.height + 52;
			if (panel.y + need > 534) panel.setY(Math.max(6, 534 - need));
			const b = button(this, panel.x + 115, panel.y + panel.height + 26, "Travel here", () => {
				this.closeOverlay();
				travel();
			}, 150, 40, true);
			c.add(b);
		}
		this.overlay = c;
	}
	closeOverlay() {
		this.overlay?.destroy(true);
		this.overlay = null;
	}
	travel(h) {
		this.busy = true;
		const p = hexCenter(h.col, h.row);
		this.render();
		this.tweens.add({
			targets: this.hero,
			x: p.x,
			y: p.y + 26,
			duration: 420,
			ease: "Sine.easeInOut",
			onComplete: () => {
				const res = this.run.move(h);
				this.busy = false;
				this.render();
				if (res.starved) this.float(`Starving: -${res.starved} HP`, p.x, p.y - 40, RED_CSS);
				else this.float("-1 ration", p.x, p.y - 40, INK_CSS);
				this.time.delayedCall(350, () => this.arrive(res.event, res.find));
			}
		});
	}
	arrive(event, find) {
		switch (event) {
			case "fight":
			case "boss":
				this.cameras.main.fadeOut(250, 15, 13, 12);
				this.time.delayedCall(260, () => this.scene.start("Combat", { run: this.run }));
				return;
			case "encounter":
				this.scene.start("Encounter", { run: this.run });
				return;
			case "camp": return this.showCamp();
			case "town": return this.scene.start("Town", { run: this.run });
			case "ruins": return this.showRuins();
			case "find": {
				const p = hexCenter(this.run.map.pos.col, this.run.map.pos.row);
				this.float(find ?? "", p.x, p.y - 70, INDIGO_CSS);
				this.render();
				return;
			}
		}
	}
	panel(title, lines, buttons) {
		this.closeOverlay();
		const c = this.add.container(0, 0).setDepth(70);
		const veil = this.add.rectangle(480, 270, 960, 540, 0, .45).setInteractive();
		const panel = notePanel(this, 260, 120, lines.map((text) => ({ text })), 440, title);
		c.add([veil, panel]);
		buttons.forEach((b, i) => {
			const bx = 480 + (i - (buttons.length - 1) / 2) * 150;
			const btn = button(this, bx, panel.y + panel.height + 34, b.label, () => {
				this.closeOverlay();
				b.act();
			}, 140, 44, true);
			if (b.enabled === false) btn.disableInteractive().setAlpha(.4);
			c.add(btn);
		});
		this.overlay = c;
	}
	showCamp() {
		const r = this.run;
		const heal = Math.ceil(r.maxHp * CAMP_HEAL);
		this.panel("Camp", [
			"A sheltered spot to make camp. Choose one:",
			`Rest: heal ${heal} HP. Companions heal too, and the fallen get back up.`,
			`Forage: find 2 rations.`,
			"Scout: climb a hill and see the land two hexes around."
		], [
			{
				label: "Rest",
				act: () => {
					r.campRest();
					this.render();
				}
			},
			{
				label: "Forage",
				act: () => {
					r.campForage();
					this.render();
				}
			},
			{
				label: "Scout",
				act: () => {
					r.campScout();
					this.render();
				}
			}
		]);
	}
	showRuins() {
		const r = this.run;
		this.panel("Ruins", [
			"Crumbling stone and a doorway into the dark. Something valuable lies within, and something guards it.",
			r.torches > 0 ? `Light a torch (you have ${r.torches}): explore safely.` : "You have no torches.",
			"Go in blind: you will likely be ambushed first."
		], [
			{
				label: "Light a torch",
				enabled: r.torches > 0,
				act: () => {
					r.enterRuins(true);
					this.showLoot();
				}
			},
			{
				label: "Go in blind",
				act: () => {
					if (r.enterRuins(false)) {
						r.pendingLoot = true;
						this.float("Ambush!", 480, 200, RED_CSS);
						this.time.delayedCall(500, () => this.scene.start("Combat", { run: r }));
					} else this.showLoot();
				}
			},
			{
				label: "Not now",
				act: () => this.render()
			}
		]);
	}
	showLoot() {
		const r = this.run;
		r.pendingLoot = false;
		const { gold, offer } = r.lootRuins();
		this.closeOverlay();
		const c = this.add.container(0, 0).setDepth(70);
		c.add(this.add.rectangle(480, 270, 960, 540, 0, .55).setInteractive());
		c.add(disp(this, 480, 70, "Treasure", 34, PAPER_CSS, {
			stroke: INK_CSS,
			strokeThickness: 5
		}).setOrigin(.5));
		c.add(txt(this, 480, 110, `+${gold} gold, and a card among the bones:`, 16, PAPER_CSS, {
			stroke: INK_CSS,
			strokeThickness: 4
		}).setOrigin(.5));
		c.add(makeCard(this, 480, 270, CARDS[offer]).setScale(1.05).disableInteractive());
		const done = () => {
			this.closeOverlay();
			this.render();
		};
		c.add(button(this, 380, 440, "Take it", () => {
			r.addCard(offer);
			done();
		}, 160, 46, true));
		c.add(button(this, 580, 440, "Leave it", done, 160, 46, true));
		this.overlay = c;
		this.render();
	}
	float(s, x, y, color) {
		const t = disp(this, x, y, s, 22, color, {
			stroke: PAPER_CSS,
			strokeThickness: 5
		}).setOrigin(.5).setDepth(60);
		this.tweens.add({
			targets: t,
			y: y - 30,
			alpha: 0,
			delay: 900,
			duration: 700,
			onComplete: () => t.destroy()
		});
	}
};
// src/scenes/TownScene.ts
var ART = {
	archer: "wren",
	cleric: "aldo",
	merc: "korga"
};
/** A town: a merchant (cards and supplies), a card-burner, and a tavern to hire a companion. */
var TownScene = class extends Phaser.Scene {
	run;
	layer;
	tip = null;
	constructor() {
		super("Town");
	}
	create(data) {
		this.run = data.run;
		backdrop(this, 6316128);
		music.play("camp");
		this.layer = this.add.container(0, 0);
		this.render();
	}
	render() {
		const r = this.run;
		const t = r.town();
		const L = this.layer;
		L.removeAll(true);
		const shade = {
			stroke: INK_CSS,
			strokeThickness: 5
		};
		L.add(disp(this, 480, 30, "The Town", 36, PAPER_CSS, shade).setOrigin(.5, 0));
		L.add(txt(this, 480, 76, `Gold ${r.gold}   ·   Rations ${r.rations}   ·   Torches ${r.torches}   ·   Deck ${r.deck.length}`, 15, PAPER_CSS, shade).setOrigin(.5, 0));
		L.add(disp(this, 290, 108, "Merchant", 22, PAPER_CSS, shade).setOrigin(.5, 0));
		t.cards.forEach((c, i) => {
			const x = 130 + i * 160;
			const def = CARDS[c.id];
			const afford = r.gold >= c.price;
			const v = makeCard(this, x, 250, def, !c.sold && afford).setScale(.9);
			if (c.sold) v.setAlpha(.25).disableInteractive();
			v.on("pointerover", () => this.showTip(def, x));
			v.on("pointerout", () => this.hideTip());
			v.on("pointerup", () => {
				if (r.buyCard(i)) this.render();
			});
			L.add(v);
			L.add(disp(this, x, 345, c.sold ? "Sold" : `${c.price} gold`, 18, c.sold ? COLORS.dim : afford ? "#f0c872" : "#d9796b", shade).setOrigin(.5, 0));
		});
		const row = (y, label, ok, act) => {
			const b = button(this, 290, y, label, () => {
				act();
				this.render();
			}, 290, 40);
			if (!ok) b.disableInteractive().setAlpha(.4);
			L.add(b);
		};
		row(410, `Buy a ration (${PRICES.ration} gold)`, r.gold >= PRICES.ration, () => r.buy("ration"));
		row(456, `Buy a torch (${PRICES.torch} gold)`, r.gold >= PRICES.torch, () => r.buy("torch"));
		row(502, t.removeUsed ? "Card removed (once per town)" : `Remove a card (${PRICES.remove} gold)`, !t.removeUsed && r.gold >= PRICES.remove, () => deckOverlay(this, r, "Remove which card?", (c) => {
			r.removeCard(c.uid);
			this.render();
		}));
		L.add(disp(this, 760, 108, "Tavern", 22, PAPER_CSS, shade).setOrigin(.5, 0));
		if (t.recruit) {
			const def = COMPANIONS[t.recruit];
			const img = this.add.image(760, 380, ART[t.recruit]).setOrigin(.5, 1);
			img.setScale(230 / img.height);
			L.add(img);
			L.add(disp(this, 760, 388, def.name, 22, PAPER_CSS, shade).setOrigin(.5, 0));
			L.add(txt(this, 760, 416, `${def.hp} HP · good at ${def.checkBonus} checks`, 13, PAPER_CSS, {
				fontStyle: "italic",
				...shade
			}).setOrigin(.5, 0));
			const full = r.party.length >= 2;
			const hire = button(this, 760, 460, full ? "Your party is full" : `Hire ${def.name}`, () => {
				r.hireFromTavern();
				this.render();
			}, 220, 44);
			if (full) hire.disableInteractive().setAlpha(.4);
			L.add(hire);
		} else L.add(txt(this, 760, 240, r.party.length >= 2 ? "Your party is full." : "Nobody here is looking for work.", 15, PAPER_CSS, {
			fontStyle: "italic",
			align: "center",
			wordWrap: { width: 260 },
			...shade
		}).setOrigin(.5));
		L.add(button(this, 870, 506, "Leave town", () => this.scene.start("Map", { run: r }), 150, 44));
	}
	showTip(def, x) {
		this.hideTip();
		const rows = keywordsIn(def);
		if (rows.length) this.tip = notePanel(this, x + 66, 160, rows, 200);
	}
	hideTip() {
		this.tip?.destroy(true);
		this.tip = null;
	}
};
// src/scenes/RecruitScene.ts
var PANEL_W = 420;
var PANEL_H = 380;
/** Stand-in for recruiting on the hex map: pick one of two companions (or go on alone). */
var RecruitScene = class extends Phaser.Scene {
	constructor() {
		super("Recruit");
	}
	create(data) {
		backdrop(this);
		music.play("camp");
		const { run, healed, start } = data;
		const next = () => start ? this.scene.start(run.mode === "map" ? "Map" : "Combat", { run }) : this.scene.start("Reward", {
			run,
			healed
		});
		txt(this, 480, 30, start ? "Choose a companion to lead into battle" : "A traveller offers to join you", 26, "#e8c98a", { fontStyle: "bold" }).setOrigin(.5);
		txt(this, 480, 62, `Party: ${run.party.length}/2 companions. They act on their own and add order cards to your deck.`, 14, COLORS.dim).setOrigin(.5);
		const choices = run.recruitChoices();
		choices.forEach((id, i) => this.panel(480 + (i - (choices.length - 1) / 2) * 450, 90, id, () => {
			run.recruit(id);
			music.sting("recruit");
			next();
		}));
		if (!start) button(this, 480, 505, "Go on alone", next, 160, 42);
	}
	panel(cx, top, id, onPick) {
		const def = COMPANIONS[id];
		const c = this.add.container(cx, top);
		const g = this.add.graphics();
		const draw = (hover) => g.clear().fillStyle(hover ? 3090488 : 2498608).fillRoundedRect(-210, 0, PANEL_W, PANEL_H, 14).lineStyle(2, hover ? 0xe8c98a : 5918056).strokeRoundedRect(-210, 0, PANEL_W, PANEL_H, 14);
		draw(false);
		c.add(g);
		const left = -192;
		c.add(txt(this, left, 14, `${def.name}, ${def.title}`, 22, COLORS.text, { fontStyle: "bold" }));
		c.add(txt(this, PANEL_W / 2 - 18, 20, `${def.hp} HP`, 15, "#ff9a8b").setOrigin(1, 0));
		c.add(txt(this, left, 46, def.blurb, 14, COLORS.dim, { fontStyle: "italic" }));
		c.add(txt(this, left, 76, "Acts each turn, alternating:", 13, "#a8e6a0"));
		def.moves.forEach((m, i) => {
			c.add(txt(this, left, 96 + i * 34, `${m.name}: ${describeEffects(m.effects)}`, 13, COLORS.text, { wordWrap: { width: 384 } }));
		});
		const a = ASPECT[def.checkBonus];
		c.add(txt(this, left, 166, `+1 ${a.name} on skill checks (coming with the map)`, 13, a.css));
		c.add(txt(this, left, 190, "Adds these orders to your deck:", 13, "#a8e6a0"));
		def.orders.forEach((o, i) => {
			const card = makeCard(this, -70 + i * 140, 290, CARDS[o]).setScale(.82);
			card.disableInteractive();
			c.add(card);
		});
		c.setSize(PANEL_W, PANEL_H).setInteractive({
			hitArea: new Phaser.Geom.Rectangle(0, PANEL_H / 2, PANEL_W, PANEL_H),
			hitAreaCallback: Phaser.Geom.Rectangle.Contains,
			useHandCursor: true
		});
		c.on("pointerover", () => draw(true));
		c.on("pointerout", () => draw(false));
		c.on("pointerup", onPick);
	}
};
// src/scenes/RewardScene.ts
var RewardScene = class extends Phaser.Scene {
	constructor() {
		super("Reward");
	}
	create(data) {
		backdrop(this);
		music.play("camp");
		const { run } = data;
		let healed = data.healed;
		txt(this, 480, 60, "Victory!", 40, "#e8c98a", { fontStyle: "bold" }).setOrigin(.5);
		const status = txt(this, 480, 105, "", 16, COLORS.dim).setOrigin(.5);
		const showStatus = () => status.setText(`${run.lastGold ? `+${run.lastGold} gold. ` : ""}Your party catches its breath (you +${healed} HP, now ${run.hp}/${run.maxHp}). Choose a card:`);
		showStatus();
		const next = () => this.scene.start(run.mode === "map" ? "Map" : "Encounter", { run });
		run.rewardChoices().forEach((id, i) => {
			const card = makeCard(this, 480 + (i - 1) * 170, 265, CARDS[id]).setScale(1.15);
			let tip = null;
			card.on("pointerover", () => {
				card.setScale(1.22);
				const rows = keywordsIn(CARDS[id]);
				if (rows.length) tip = notePanel(this, card.x + (i === 2 ? -300 : 90), 150, rows, 210);
			});
			card.on("pointerout", () => {
				card.setScale(1.15);
				tip?.destroy(true);
				tip = null;
			});
			card.on("pointerup", () => {
				run.addCard(id);
				next();
			});
		});
		button(this, 480, 440, "Skip", next, 140, 44);
		const supplies = txt(this, 830, 400, "", 13, COLORS.dim).setOrigin(.5);
		const eat = button(this, 830, 440, `Eat a ration (+8 HP)`, () => {
			const got = run.eatRation();
			if (got) healed += got;
			refresh();
		}, 220, 44);
		const refresh = () => {
			showStatus();
			supplies.setText(`Rations: ${run.rations}   Torches: ${run.torches}`);
			if (run.rations <= 0 || run.hp >= run.maxHp) eat.disableInteractive().setAlpha(.4);
		};
		refresh();
		txt(this, 480, 485, `Deck: ${run.deck.length} cards. A thinner deck draws its best cards more often.`, 13, COLORS.dim).setOrigin(.5);
	}
};
// src/scenes/TitleScene.ts
/** Columns for the class line-up. */
var COLS = [
	150,
	360,
	570
];
var FEET = 418;
var ART_H = 300;
var TitleScene = class extends Phaser.Scene {
	chosen = "fighter";
	layer;
	constructor() {
		super("Title");
	}
	create() {
		backdrop(this, 6974058);
		music.play("title");
		const shade = {
			stroke: INK_CSS,
			strokeThickness: 6
		};
		disp(this, 926, 26, "Ink & Iron", 64, PAPER_CSS, shade).setOrigin(1, 0);
		txt(this, 922, 108, "a fantasy deckbuilder", 16, COLORS.dim, {
			fontStyle: "italic",
			...shade
		}).setOrigin(1, 0);
		txt(this, 922, 150, "Choose who leads the party.", 17, PAPER_CSS, shade).setOrigin(1, 0);
		this.layer = this.add.container(0, 0);
		this.draw();
	}
	draw() {
		const L = this.layer;
		L.removeAll(true);
		const shade = {
			stroke: INK_CSS,
			strokeThickness: 5
		};
		CLASS_ORDER.forEach((id, i) => {
			const cls = CLASSES[id];
			const x = COLS[i];
			const on = id === this.chosen;
			const img = this.add.image(x, FEET, cls.art).setOrigin(.5, 1);
			img.setScale((on ? ART_H * 1.08 : ART_H) / (img.height - 8));
			if (!on) img.setTint(9079434);
			L.add(img);
			L.add(disp(this, x, 176, cls.name.replace(/^The /, ""), on ? 26 : 22, on ? PAPER_CSS : COLORS.dim, shade).setOrigin(.5, 1).setY(FEET - img.displayHeight - 4));
			const hit = this.add.zone(x, FEET - ART_H / 2, 190, ART_H).setInteractive({ useHandCursor: true });
			hit.on("pointerup", () => {
				this.chosen = id;
				this.draw();
			});
			L.add(hit);
		});
		L.add(piece(this, "band", 480, 437));
		const cls = CLASSES[this.chosen];
		L.add(disp(this, 40, 410, `${cls.name} · ${cls.tagline}`, 26, PAPER_CSS));
		L.add(txt(this, 40, 448, cls.blurb, 15, PAPER_CSS, { wordWrap: { width: 560 } }));
		L.add(txt(this, 40, 496, `${cls.hp} HP · ${ASPECT[cls.aspect].name}`, 14, "#e0a59c", { fontStyle: "italic" }));
		L.add(button(this, 810, 464, `Begin as ${cls.name.replace(/^The /, "")}`, () => this.begin(), 230, 56));
	}
	begin() {
		const run = new Run(Date.now(), this.chosen);
		if (run.pendingRecruit) this.scene.start("Recruit", {
			run,
			healed: 0,
			start: true
		});
		else this.scene.start("Map", { run });
	}
};
// src/main.ts
/** Wait for the ink lettering so the first frame isn't drawn in a fallback font. */
async function fontsReady() {
	const faces = [
		"20px \"Pirata One\"",
		"20px \"IM Fell English\"",
		"italic 20px \"IM Fell English\""
	];
	const timeout = new Promise((r) => setTimeout(r, 2500));
	try {
		await Promise.race([Promise.all(faces.map((f) => document.fonts.load(f))), timeout]);
	} catch {}
}
fontsReady().then(() => {
	const game = new Phaser.Game({
		type: Phaser.AUTO,
		parent: "game",
		backgroundColor: COLORS.bg,
		scale: {
			mode: Phaser.Scale.FIT,
			autoCenter: Phaser.Scale.CENTER_BOTH,
			width: 1920,
			height: 1080
		},
		scene: [
			BootScene,
			TitleScene,
			CombatScene,
			RecruitScene,
			RewardScene,
			EncounterScene,
			EndScene,
			MapScene,
			TownScene,
			HudScene
		]
	});
	window.game = game;
});
