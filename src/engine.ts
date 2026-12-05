export type FollowUpUrgency = 'overdue' | 'due-today' | 'due-soon' | 'scheduled' | 'missing-followup';
export type InteractionChannel = 'call' | 'email' | 'meeting' | 'demo' | 'note';

export const FREE_MAX_DEALS = 150;
export const PRO_MAX_DEALS = 5000;

export const DEFAULT_STAGE_PROBABILITIES: Record<string, number> = {
	Lead: 15,
	Qualified: 35,
	Proposal: 60,
	Negotiation: 80,
	'Closed Won': 100,
	'Closed Lost': 0,
};

export interface BasePipelineConfig {
	viewName: string;
	scopeFolder: string;
	scopeTag: string;
	stageProperty: string;
	amountProperty: string;
	probabilityProperty: string;
	followUpProperty: string;
	closeDateProperty: string;
	ownerProperty: string;
	accountProperty: string;
}

export interface CrmInteractionEntry {
	date: string;
	channel: InteractionChannel;
	summary: string;
}

export interface CrmDealNote {
	path: string;
	title: string;
	folder: string;
	tags: string[];
	properties: Record<string, unknown>;
	body?: string;
}

export interface CrmDealCard {
	path: string;
	title: string;
	account: string;
	owner: string;
	stage: string;
	amount: number;
	probability: number;
	weightedAmount: number;
	nextFollowUp: string;
	closeDate: string;
	urgency: FollowUpUrgency;
	daysUntilFollowUp: number | null;
	interactionCount: number;
	lastInteraction: CrmInteractionEntry | null;
}

export interface StageRollup {
	stage: string;
	defaultProbability: number;
	dealCount: number;
	grossAmount: number;
	weightedAmount: number;
	avgDealSize: number;
	cards: CrmDealCard[];
}

export interface FollowUpAlert {
	path: string;
	title: string;
	account: string;
	owner: string;
	stage: string;
	nextFollowUp: string;
	urgency: FollowUpUrgency;
	daysDelta: number | null;
	weightedAmount: number;
}

export interface ForecastMonthRow {
	month: string;
	dealCount: number;
	committedAmount: number;
	weightedAmount: number;
	bestCaseAmount: number;
}

export interface OwnerRollup {
	owner: string;
	dealCount: number;
	grossAmount: number;
	weightedAmount: number;
	overdueCount: number;
}

export interface CrmPipelineInput {
	records: CrmDealNote[];
	baseYaml?: string;
	stages?: string[];
	stageProbabilities?: Record<string, number>;
	scopeFolder?: string;
	scopeTag?: string;
	stageProperty?: string;
	amountProperty?: string;
	probabilityProperty?: string;
	followUpProperty?: string;
	closeDateProperty?: string;
	ownerProperty?: string;
	accountProperty?: string;
	referenceDateIso?: string;
	dueSoonDays?: number;
	currencySymbol?: string;
	isPro?: boolean;
}

export interface CrmPipelineReport {
	viewName: string;
	currencySymbol: string;
	scannedDeals: number;
	truncatedDeals: number;
	openDeals: number;
	wonDeals: number;
	lostDeals: number;
	winRatePercent: number;
	totalGrossPipeline: number;
	totalWeightedRevenue: number;
	closedWonRevenue: number;
	overdueCount: number;
	dueSoonCount: number;
	stages: StageRollup[];
	alerts: FollowUpAlert[];
	ownerRollups: OwnerRollup[];
	forecast: ForecastMonthRow[];
	markdownSummary: string;
	csvContent: string;
}

function round2(n: number): number {
	return Math.round(n * 100) / 100;
}

function strProp(props: Record<string, unknown>, key: string, fallback = ''): string {
	const raw = props[key];
	if (typeof raw === 'string') {
		const trimmed = raw.trim();
		if (!trimmed) return fallback;
		const linkMatch = /^\[\[([^\]|]+)(?:\|([^\]]+))?\]\]$/.exec(trimmed);
		if (linkMatch) {
			const target = (linkMatch[2] ?? linkMatch[1] ?? '').trim();
			const leaf = target.includes('/') ? target.slice(target.lastIndexOf('/') + 1) : target;
			return leaf.trim() || fallback;
		}
		return trimmed;
	}
	if (typeof raw === 'number' && Number.isFinite(raw)) return String(raw);
	return fallback;
}

function numProp(props: Record<string, unknown>, key: string): number | null {
	const raw = props[key];
	if (typeof raw === 'number' && Number.isFinite(raw)) return raw;
	if (typeof raw === 'string') {
		const cleaned = raw.trim().replace(/[$€£¥%,\s]/g, '');
		if (!cleaned) return null;
		const suffixMatch = /^([+-]?\d+(?:\.\d+)?)([kKmM])$/.exec(cleaned);
		if (suffixMatch?.[1] && suffixMatch[2]) {
			const base = Number(suffixMatch[1]);
			const mult = suffixMatch[2].toLowerCase() === 'm' ? 1_000_000 : 1_000;
			return Number.isFinite(base) ? round2(base * mult) : null;
		}
		const parsed = Number(cleaned);
		return Number.isFinite(parsed) ? parsed : null;
	}
	return null;
}

export function parseBasePipelineConfig(yamlText: string): Partial<BasePipelineConfig> {
	const out: Partial<BasePipelineConfig> = {};
	const lines = yamlText.split(/\r?\n/);
	for (const rawLine of lines) {
		const line = rawLine.trim();
		if (!line || line.startsWith('#')) continue;
		const nameMatch = /^name:\s*["']?([^"'#]+)["']?$/i.exec(line);
		if (nameMatch?.[1] && !out.viewName) out.viewName = nameMatch[1].trim();

		const folderMatch = /file\.inFolder\(["']([^"']+)["']\)/.exec(line);
		if (folderMatch?.[1]) out.scopeFolder = folderMatch[1].trim();

		const tagMatch = /file\.hasTag\(["']#?([^"']+)["']\)/.exec(line);
		if (tagMatch?.[1]) out.scopeTag = tagMatch[1].trim();

		const kv = /^(stageProperty|amountProperty|probabilityProperty|followUpProperty|closeDateProperty|ownerProperty|accountProperty):\s*["']?([a-zA-Z0-9_-]+)["']?$/.exec(
			line,
		);
		if (kv?.[1] && kv[2]) {
			out[kv[1] as keyof BasePipelineConfig] = kv[2];
		}
	}
	return out;
}

export function parseStageProbabilitiesCsv(raw: string): Record<string, number> {
	const map: Record<string, number> = { ...DEFAULT_STAGE_PROBABILITIES };
	for (const part of raw.split(',')) {
		const idx = part.indexOf('=');
		if (idx === -1) continue;
		const stage = part.slice(0, idx).trim();
		const prob = Number(part.slice(idx + 1).trim().replace(/%$/, ''));
		if (stage && Number.isFinite(prob)) {
			map[stage] = Math.max(0, Math.min(100, Math.round(prob)));
		}
	}
	return map;
}

function parseIsoDayMs(iso: string): number | null {
	const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso.trim());
	if (!m) return null;
	const y = Number(m[1]);
	const mo = Number(m[2]);
	const d = Number(m[3]);
	const dt = new Date(Date.UTC(y, mo - 1, d));
	if (dt.getUTCFullYear() !== y || dt.getUTCMonth() + 1 !== mo || dt.getUTCDate() !== d) {
		return null;
	}
	const ms = dt.getTime();
	return Number.isFinite(ms) ? ms : null;
}

export function evaluateFollowUpStatus(
	nextFollowUpIso: string,
	stage: string,
	referenceDateIso: string,
	dueSoonDays = 3,
): { urgency: FollowUpUrgency; daysDelta: number | null } {
	const lowerStage = stage.toLowerCase();
	if (lowerStage === 'closed won' || lowerStage === 'closed lost') {
		return { urgency: 'scheduled', daysDelta: null };
	}
	const targetMs = parseIsoDayMs(nextFollowUpIso);
	const refMs = parseIsoDayMs(referenceDateIso);
	if (targetMs === null || refMs === null) {
		return { urgency: 'missing-followup', daysDelta: null };
	}
	const daysDelta = Math.round((targetMs - refMs) / 86_400_000);
	if (daysDelta < 0) return { urgency: 'overdue', daysDelta };
	if (daysDelta === 0) return { urgency: 'due-today', daysDelta };
	if (daysDelta <= Math.max(1, dueSoonDays)) return { urgency: 'due-soon', daysDelta };
	return { urgency: 'scheduled', daysDelta };
}

const VALID_CHANNELS = new Set<InteractionChannel>(['call', 'email', 'meeting', 'demo', 'note']);

export function parseInteractionTimeline(body: string): CrmInteractionEntry[] {
	if (!body.trim()) return [];
	const entries: CrmInteractionEntry[] = [];
	const lines = body.split(/\r?\n/);
	for (const raw of lines) {
		const line = raw.trim();
		const callout = /^>\s*\[!\w+\]\s*(\d{4}-\d{2}-\d{2})\s*\|\s*([a-zA-Z]+)\s*\|\s*(.+)$/.exec(line);
		if (callout?.[1] && callout[2] && callout[3]) {
			const ch = callout[2].toLowerCase() as InteractionChannel;
			entries.push({
				date: callout[1],
				channel: VALID_CHANNELS.has(ch) ? ch : 'note',
				summary: callout[3].trim(),
			});
			continue;
		}
		const bullet = /^[-*]\s*(\d{4}-\d{2}-\d{2})\s*\[([a-zA-Z]+)\]\s*(.+)$/.exec(line);
		if (bullet?.[1] && bullet[2] && bullet[3]) {
			const ch = bullet[2].toLowerCase() as InteractionChannel;
			entries.push({
				date: bullet[1],
				channel: VALID_CHANNELS.has(ch) ? ch : 'note',
				summary: bullet[3].trim(),
			});
		}
	}
	return entries.sort((a, b) => b.date.localeCompare(a.date));
}

export function formatInteractionCallout(entry: CrmInteractionEntry): string {
	const label = entry.channel.charAt(0).toUpperCase() + entry.channel.slice(1);
	return `> [!info] ${entry.date} | ${label} | ${entry.summary.trim()}`;
}

export function applyDealStageUpdate(
	content: string,
	stageProperty: string,
	newStage: string,
): string {
	const prop = stageProperty.trim() || 'stage';
	const fmMatch = /^---\r?\n([\s\S]*?)\r?\n---/.exec(content);
	if (!fmMatch) {
		return `---\n${prop}: ${newStage}\n---\n\n${content}`;
	}
	const fmBody = fmMatch[1] ?? '';
	const escaped = prop.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
	const lineRe = new RegExp(`^${escaped}\\s*:.*$`, 'm');
	const updatedFm = lineRe.test(fmBody)
		? fmBody.replace(lineRe, `${prop}: ${newStage}`)
		: `${fmBody}\n${prop}: ${newStage}`;
	return content.replace(fmMatch[0], `---\n${updatedFm}\n---`);
}

function csvEscape(val: string | number): string {
	const s = String(val);
	if (/[",\r\n]/.test(s)) {
		return `"${s.replace(/"/g, '""')}"`;
	}
	return s;
}

export function formatPipelineCsv(cards: CrmDealCard[]): string {
	const headers = [
		'Deal',
		'Account',
		'Owner',
		'Stage',
		'Amount',
		'Probability',
		'WeightedRevenue',
		'NextFollowUp',
		'Urgency',
		'CloseDate',
		'Interactions',
		'Path',
	];
	const rows = [headers.join(',')];
	for (const c of cards) {
		rows.push(
			[
				csvEscape(c.title),
				csvEscape(c.account),
				csvEscape(c.owner),
				csvEscape(c.stage),
				csvEscape(c.amount),
				csvEscape(c.probability),
				csvEscape(c.weightedAmount),
				csvEscape(c.nextFollowUp),
				csvEscape(c.urgency),
				csvEscape(c.closeDate),
				csvEscape(c.interactionCount),
				csvEscape(c.path),
			].join(','),
		);
	}
	return rows.join('\n');
}

export function buildRevenueForecast(cards: CrmDealCard[]): ForecastMonthRow[] {
	const byMonth = new Map<
		string,
		{ dealCount: number; committedAmount: number; weightedAmount: number; bestCaseAmount: number }
	>();

	for (const card of cards) {
		if (card.stage.toLowerCase() === 'closed lost') continue;
		const monthMatch = /^(\d{4}-\d{2})/.exec(card.closeDate);
		const month = monthMatch?.[1] ?? 'Unscheduled';
		const row = byMonth.get(month) ?? {
			dealCount: 0,
			committedAmount: 0,
			weightedAmount: 0,
			bestCaseAmount: 0,
		};
		row.dealCount++;
		if (card.probability >= 80 || card.stage.toLowerCase() === 'closed won') {
			row.committedAmount = round2(row.committedAmount + card.amount);
		}
		row.weightedAmount = round2(row.weightedAmount + card.weightedAmount);
		row.bestCaseAmount = round2(row.bestCaseAmount + card.amount);
		byMonth.set(month, row);
	}

	return [...byMonth.entries()]
		.map(([month, data]) => ({ month, ...data }))
		.sort((a, b) => a.month.localeCompare(b.month));
}

function buildMarkdownSummary(
	viewName: string,
	currency: string,
	totalGross: number,
	totalWeighted: number,
	closedWon: number,
	winRatePercent: number,
	stages: StageRollup[],
	alerts: FollowUpAlert[],
	forecast: ForecastMonthRow[],
): string {
	const lines: string[] = [
		`# ${viewName}`,
		'',
		`- Gross open pipeline: ${currency}${totalGross.toLocaleString('en-US')}`,
		`- Weighted revenue: ${currency}${totalWeighted.toLocaleString('en-US')}`,
		`- Closed won revenue: ${currency}${closedWon.toLocaleString('en-US')}`,
		`- Win rate: ${winRatePercent.toFixed(1)}%`,
		`- Active follow-up alerts: ${alerts.length}`,
		'',
		'## Stage Rollups',
		'',
		'| Stage | Deals | Gross | Weighted | Avg Deal |',
		'| --- | ---: | ---: | ---: | ---: |',
	];

	for (const s of stages) {
		lines.push(
			`| ${s.stage} | ${s.dealCount} | ${currency}${s.grossAmount} | ${currency}${s.weightedAmount} | ${currency}${s.avgDealSize} |`,
		);
	}

	if (forecast.length > 0) {
		lines.push('', '## Revenue Forecast', '', '| Close Month | Deals | Committed | Weighted | Best Case |', '| --- | ---: | ---: | ---: | ---: |');
		for (const f of forecast) {
			lines.push(
				`| ${f.month} | ${f.dealCount} | ${currency}${f.committedAmount} | ${currency}${f.weightedAmount} | ${currency}${f.bestCaseAmount} |`,
			);
		}
	}

	return lines.join('\n');
}

export function buildCrmPipelineBoard(input: CrmPipelineInput): CrmPipelineReport {
	const isPro = Boolean(input.isPro);
	const parsedBase = input.baseYaml ? parseBasePipelineConfig(input.baseYaml) : {};
	const viewName = parsedBase.viewName || 'CRM Deal Pipeline';
	const scopeFolder = (input.scopeFolder ?? parsedBase.scopeFolder ?? '').trim().replace(/^\/+|\/+$/g, '');
	const scopeTag = (input.scopeTag ?? parsedBase.scopeTag ?? '').trim().replace(/^#/, '').toLowerCase();

	const stageProperty = input.stageProperty ?? parsedBase.stageProperty ?? 'stage';
	const amountProperty = input.amountProperty ?? parsedBase.amountProperty ?? 'amount';
	const probabilityProperty = input.probabilityProperty ?? parsedBase.probabilityProperty ?? 'probability';
	const followUpProperty = input.followUpProperty ?? parsedBase.followUpProperty ?? 'next_followup';
	const closeDateProperty = input.closeDateProperty ?? parsedBase.closeDateProperty ?? 'close_date';
	const ownerProperty = input.ownerProperty ?? parsedBase.ownerProperty ?? 'owner';
	const accountProperty = input.accountProperty ?? parsedBase.accountProperty ?? 'account';
	const referenceDateIso = input.referenceDateIso ?? '2026-12-02';
	const dueSoonDays = input.dueSoonDays ?? 3;
	const currencySymbol = input.currencySymbol ?? '$';

	const stageProbabilities: Record<string, number> = {
		...DEFAULT_STAGE_PROBABILITIES,
		...(input.stageProbabilities ?? {}),
	};
	const orderedStages =
		input.stages && input.stages.length > 0
			? [...input.stages]
			: ['Lead', 'Qualified', 'Proposal', 'Negotiation', 'Closed Won'];

	const filtered = input.records.filter((rec) => {
		if (scopeFolder) {
			const folderMatch = rec.folder === scopeFolder || rec.folder.startsWith(`${scopeFolder}/`);
			if (!folderMatch) return false;
		}
		if (scopeTag) {
			const hasTag = rec.tags.some((t) => {
				const norm = t.replace(/^#/, '').toLowerCase();
				return norm === scopeTag || norm.startsWith(`${scopeTag}/`);
			});
			if (!hasTag) return false;
		}
		return true;
	});

	const limit = isPro ? PRO_MAX_DEALS : FREE_MAX_DEALS;
	const active = filtered.slice(0, limit);
	const truncatedDeals = Math.max(0, filtered.length - active.length);

	const cards: CrmDealCard[] = active.map((rec) => {
		const stage = strProp(rec.properties, stageProperty, orderedStages[0] ?? 'Lead');
		const amount = Math.max(0, numProp(rec.properties, amountProperty) ?? 0);
		const explicitProb = numProp(rec.properties, probabilityProperty);
		const probability =
			explicitProb !== null
				? Math.max(0, Math.min(100, Math.round(explicitProb)))
				: (stageProbabilities[stage] ?? 25);
		const weightedAmount = round2((amount * probability) / 100);
		const nextFollowUp = strProp(rec.properties, followUpProperty, '');
		const closeDate = strProp(rec.properties, closeDateProperty, '');
		const owner = strProp(rec.properties, ownerProperty, 'Unassigned');
		const account = strProp(rec.properties, accountProperty, rec.title);
		const followUp = evaluateFollowUpStatus(nextFollowUp, stage, referenceDateIso, dueSoonDays);
		const interactions = parseInteractionTimeline(rec.body ?? '');

		return {
			path: rec.path,
			title: rec.title,
			account,
			owner,
			stage,
			amount: round2(amount),
			probability,
			weightedAmount,
			nextFollowUp,
			closeDate,
			urgency: followUp.urgency,
			daysUntilFollowUp: followUp.daysDelta,
			interactionCount: interactions.length,
			lastInteraction: interactions[0] ?? null,
		};
	});

	const stageMap = new Map<string, CrmDealCard[]>();
	for (const st of orderedStages) stageMap.set(st, []);
	for (const card of cards) {
		const bucket = stageMap.get(card.stage) ?? [];
		bucket.push(card);
		stageMap.set(card.stage, bucket);
	}

	const stages: StageRollup[] = [];
	for (const [stage, bucket] of stageMap.entries()) {
		bucket.sort((a, b) => b.weightedAmount - a.weightedAmount || a.title.localeCompare(b.title));
		const grossAmount = round2(bucket.reduce((s, c) => s + c.amount, 0));
		const weightedAmount = round2(bucket.reduce((s, c) => s + c.weightedAmount, 0));
		const avgDealSize = bucket.length > 0 ? round2(grossAmount / bucket.length) : 0;
		stages.push({
			stage,
			defaultProbability: stageProbabilities[stage] ?? 25,
			dealCount: bucket.length,
			grossAmount,
			weightedAmount,
			avgDealSize,
			cards: bucket,
		});
	}

	let openDeals = 0;
	let wonDeals = 0;
	let lostDeals = 0;
	let totalGrossPipeline = 0;
	let totalWeightedRevenue = 0;
	let closedWonRevenue = 0;

	for (const card of cards) {
		const lower = card.stage.toLowerCase();
		if (lower === 'closed won') {
			wonDeals++;
			closedWonRevenue = round2(closedWonRevenue + card.amount);
		} else if (lower === 'closed lost') {
			lostDeals++;
		} else {
			openDeals++;
			totalGrossPipeline = round2(totalGrossPipeline + card.amount);
			totalWeightedRevenue = round2(totalWeightedRevenue + card.weightedAmount);
		}
	}

	const closedTotal = wonDeals + lostDeals;
	const winRatePercent = closedTotal > 0 ? round2((wonDeals / closedTotal) * 100) : 0;

	const urgencyRank: Record<FollowUpUrgency, number> = {
		overdue: 0,
		'due-today': 1,
		'due-soon': 2,
		'missing-followup': 3,
		scheduled: 4,
	};

	const alerts: FollowUpAlert[] = cards
		.filter((c) => c.urgency !== 'scheduled')
		.map((c) => ({
			path: c.path,
			title: c.title,
			account: c.account,
			owner: c.owner,
			stage: c.stage,
			nextFollowUp: c.nextFollowUp,
			urgency: c.urgency,
			daysDelta: c.daysUntilFollowUp,
			weightedAmount: c.weightedAmount,
		}))
		.sort((a, b) => {
			const r = urgencyRank[a.urgency] - urgencyRank[b.urgency];
			if (r !== 0) return r;
			return b.weightedAmount - a.weightedAmount || a.title.localeCompare(b.title);
		});

	const overdueCount = alerts.filter((a) => a.urgency === 'overdue').length;
	const dueSoonCount = alerts.filter((a) => a.urgency === 'due-today' || a.urgency === 'due-soon').length;

	const ownerRollups: OwnerRollup[] = [];
	if (isPro) {
		const byOwner = new Map<string, OwnerRollup>();
		for (const card of cards) {
			const row = byOwner.get(card.owner) ?? {
				owner: card.owner,
				dealCount: 0,
				grossAmount: 0,
				weightedAmount: 0,
				overdueCount: 0,
			};
			row.dealCount++;
			row.grossAmount = round2(row.grossAmount + card.amount);
			row.weightedAmount = round2(row.weightedAmount + card.weightedAmount);
			if (card.urgency === 'overdue') row.overdueCount++;
			byOwner.set(card.owner, row);
		}
		ownerRollups.push(
			...[...byOwner.values()].sort((a, b) => b.weightedAmount - a.weightedAmount || a.owner.localeCompare(b.owner)),
		);
	}

	const forecast = isPro ? buildRevenueForecast(cards) : [];
	const csvContent = isPro ? formatPipelineCsv(cards) : '';
	const markdownSummary = buildMarkdownSummary(
		viewName,
		currencySymbol,
		totalGrossPipeline,
		totalWeightedRevenue,
		closedWonRevenue,
		winRatePercent,
		stages,
		alerts,
		forecast,
	);

	return {
		viewName,
		currencySymbol,
		scannedDeals: cards.length,
		truncatedDeals,
		openDeals,
		wonDeals,
		lostDeals,
		winRatePercent,
		totalGrossPipeline,
		totalWeightedRevenue,
		closedWonRevenue,
		overdueCount,
		dueSoonCount,
		stages,
		alerts,
		ownerRollups,
		forecast,
		markdownSummary,
		csvContent,
	};
}
