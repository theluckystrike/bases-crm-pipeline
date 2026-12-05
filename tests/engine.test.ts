import { describe, expect, it } from 'vitest';
import {
	applyDealStageUpdate,
	buildCrmPipelineBoard,
	buildRevenueForecast,
	evaluateFollowUpStatus,
	formatInteractionCallout,
	formatPipelineCsv,
	FREE_MAX_DEALS,
	parseBasePipelineConfig,
	parseInteractionTimeline,
	parseStageProbabilitiesCsv,
	type CrmDealNote,
} from '../src/engine';

const SAMPLE_DEALS: CrmDealNote[] = [
	{
		path: 'Deals/Acme-Enterprise.md',
		title: 'Acme-Enterprise',
		folder: 'Deals',
		tags: ['crm', 'enterprise'],
		properties: {
			account: 'Acme Corp',
			owner: 'Alice',
			stage: 'Negotiation',
			amount: 40000,
			probability: 80,
			next_followup: '2026-11-30',
			close_date: '2026-12-15',
		},
		body: '> [!info] 2026-11-28 | Call | Confirmed legal redlines\n- 2026-11-20 [demo] Security review passed',
	},
	{
		path: 'Deals/Globex-Team.md',
		title: 'Globex-Team',
		folder: 'Deals',
		tags: ['crm'],
		properties: {
			account: 'Globex Inc',
			owner: 'Bob',
			stage: 'Proposal',
			amount: '$15,000',
			next_followup: '2026-12-02',
			close_date: '2026-12-22',
		},
		body: '- 2026-11-25 [email] Sent annual pricing sheet',
	},
	{
		path: 'Deals/Initech-Starter.md',
		title: 'Initech-Starter',
		folder: 'Deals',
		tags: ['crm'],
		properties: {
			account: 'Initech',
			owner: 'Alice',
			stage: 'Qualified',
			amount: 10000,
			next_followup: '2026-12-04',
			close_date: '2027-01-10',
		},
	},
	{
		path: 'Deals/Soylent-Renewal.md',
		title: 'Soylent-Renewal',
		folder: 'Deals',
		tags: ['crm'],
		properties: {
			account: 'Soylent',
			owner: 'Bob',
			stage: 'Closed Won',
			amount: 25000,
			close_date: '2026-12-01',
		},
	},
	{
		path: 'Deals/Umbrella-Lost.md',
		title: 'Umbrella-Lost',
		folder: 'Deals',
		tags: ['crm'],
		properties: {
			account: 'Umbrella',
			owner: 'Alice',
			stage: 'Closed Lost',
			amount: 12000,
			close_date: '2026-11-29',
		},
	},
];

describe('bases-crm-pipeline engine', () => {
	it('parses .base YAML filters and custom property names', () => {
		const parsed = parseBasePipelineConfig(`
name: Q4 Sales Pipeline
filters:
  and:
    - file.inFolder("Deals")
    - file.hasTag("crm")
stageProperty: deal_stage
amountProperty: acv
`);
		expect(parsed.viewName).toBe('Q4 Sales Pipeline');
		expect(parsed.scopeFolder).toBe('Deals');
		expect(parsed.scopeTag).toBe('crm');
		expect(parsed.stageProperty).toBe('deal_stage');
		expect(parsed.amountProperty).toBe('acv');
	});

	it('parses stage probabilities CSV and clamps bounds', () => {
		const map = parseStageProbabilitiesCsv('Lead=10%, Negotiation=95, Custom=150');
		expect(map.Lead).toBe(10);
		expect(map.Negotiation).toBe(95);
		expect(map.Custom).toBe(100);
	});

	it('computes weighted revenue rollups and win rate accurately', () => {
		const report = buildCrmPipelineBoard({
			records: SAMPLE_DEALS,
			referenceDateIso: '2026-12-02',
		});
		expect(report.openDeals).toBe(3);
		expect(report.wonDeals).toBe(1);
		expect(report.lostDeals).toBe(1);
		expect(report.winRatePercent).toBe(50);
		expect(report.totalGrossPipeline).toBe(65000);
		// 40000*0.8 + 15000*0.6 + 10000*0.35 = 32000 + 9000 + 3500 = 44500
		expect(report.totalWeightedRevenue).toBe(44500);
		expect(report.closedWonRevenue).toBe(25000);
	});

	it('classifies overdue, due-today, due-soon, scheduled, and missing follow-ups', () => {
		expect(evaluateFollowUpStatus('2026-11-30', 'Negotiation', '2026-12-02', 3)).toEqual({
			urgency: 'overdue',
			daysDelta: -2,
		});
		expect(evaluateFollowUpStatus('2026-12-02', 'Proposal', '2026-12-02', 3)).toEqual({
			urgency: 'due-today',
			daysDelta: 0,
		});
		expect(evaluateFollowUpStatus('2026-12-04', 'Qualified', '2026-12-02', 3)).toEqual({
			urgency: 'due-soon',
			daysDelta: 2,
		});
		expect(evaluateFollowUpStatus('2026-12-20', 'Lead', '2026-12-02', 3)).toEqual({
			urgency: 'scheduled',
			daysDelta: 18,
		});
		expect(evaluateFollowUpStatus('', 'Lead', '2026-12-02', 3)).toEqual({
			urgency: 'missing-followup',
			daysDelta: null,
		});
	});

	it('ignores follow-up alerts on closed deals', () => {
		expect(evaluateFollowUpStatus('', 'Closed Won', '2026-12-02', 3).urgency).toBe('scheduled');
		expect(evaluateFollowUpStatus('2026-10-01', 'Closed Lost', '2026-12-02', 3).urgency).toBe('scheduled');
	});

	it('sorts follow-up alerts by urgency then weighted amount', () => {
		const report = buildCrmPipelineBoard({
			records: SAMPLE_DEALS,
			referenceDateIso: '2026-12-02',
		});
		expect(report.overdueCount).toBe(1);
		expect(report.dueSoonCount).toBe(2);
		expect(report.alerts[0]!.title).toBe('Acme-Enterprise');
		expect(report.alerts[0]!.urgency).toBe('overdue');
		expect(report.alerts[1]!.urgency).toBe('due-today');
		expect(report.alerts[2]!.urgency).toBe('due-soon');
	});

	it('parses callout and bullet interaction timelines newest first', () => {
		const entries = parseInteractionTimeline(SAMPLE_DEALS[0]!.body ?? '');
		expect(entries.length).toBe(2);
		expect(entries[0]).toEqual({
			date: '2026-11-28',
			channel: 'call',
			summary: 'Confirmed legal redlines',
		});
		expect(entries[1]!.channel).toBe('demo');
	});

	it('formats standardized Obsidian interaction callouts', () => {
		const callout = formatInteractionCallout({
			date: '2026-12-02',
			channel: 'meeting',
			summary: 'Executive pricing alignment',
		});
		expect(callout).toBe('> [!info] 2026-12-02 | Meeting | Executive pricing alignment');
	});

	it('updates stage property inside existing YAML frontmatter', () => {
		const src = '---\nstage: Proposal\namount: 15000\n---\nBody text';
		const next = applyDealStageUpdate(src, 'stage', 'Negotiation');
		expect(next).toContain('stage: Negotiation');
		expect(next).toContain('amount: 15000');
		expect(next).toContain('Body text');
	});

	it('adds YAML frontmatter when missing during stage update', () => {
		const next = applyDealStageUpdate('Plain note body', 'stage', 'Qualified');
		expect(next).toBe('---\nstage: Qualified\n---\n\nPlain note body');
	});

	it('appends stage property when frontmatter lacks it', () => {
		const src = '---\namount: 5000\n---\nNotes';
		const next = applyDealStageUpdate(src, 'stage', 'Lead');
		expect(next).toContain('amount: 5000\nstage: Lead');
	});

	it('filters deals by scopeFolder and scopeTag', () => {
		const extra: CrmDealNote = {
			path: 'Archive/Old-Deal.md',
			title: 'Old-Deal',
			folder: 'Archive',
			tags: ['legacy'],
			properties: { stage: 'Lead', amount: 9000 },
		};
		const report = buildCrmPipelineBoard({
			records: [...SAMPLE_DEALS, extra],
			scopeFolder: 'Deals',
			scopeTag: 'enterprise',
			referenceDateIso: '2026-12-02',
		});
		expect(report.scannedDeals).toBe(1);
		expect(report.totalGrossPipeline).toBe(40000);
	});

	it('enforces Free cap of 150 deals and expands in Pro', () => {
		const many: CrmDealNote[] = Array.from({ length: 162 }, (_, i) => ({
			path: `Deals/Deal-${i}.md`,
			title: `Deal-${i}`,
			folder: 'Deals',
			tags: ['crm'],
			properties: { stage: 'Lead', amount: 1000 },
		}));
		const freeRep = buildCrmPipelineBoard({ records: many, isPro: false });
		expect(freeRep.scannedDeals).toBe(FREE_MAX_DEALS);
		expect(freeRep.truncatedDeals).toBe(12);

		const proRep = buildCrmPipelineBoard({ records: many, isPro: true });
		expect(proRep.scannedDeals).toBe(162);
		expect(proRep.truncatedDeals).toBe(0);
	});

	it('builds multi-month revenue forecast in Pro and hides it in Free', () => {
		const freeRep = buildCrmPipelineBoard({ records: SAMPLE_DEALS, isPro: false });
		expect(freeRep.forecast).toEqual([]);
		expect(freeRep.ownerRollups).toEqual([]);
		expect(freeRep.csvContent).toBe('');

		const proRep = buildCrmPipelineBoard({ records: SAMPLE_DEALS, isPro: true });
		expect(proRep.forecast.length).toBe(2);
		expect(proRep.forecast[0]!.month).toBe('2026-12');
		expect(proRep.forecast[0]!.committedAmount).toBe(65000);
		expect(proRep.forecast[1]!.month).toBe('2027-01');
	});

	it('computes per-owner pipeline rollups in Pro', () => {
		const proRep = buildCrmPipelineBoard({
			records: SAMPLE_DEALS,
			referenceDateIso: '2026-12-02',
			isPro: true,
		});
		const alice = proRep.ownerRollups.find((o) => o.owner === 'Alice');
		expect(alice).toBeDefined();
		expect(alice!.overdueCount).toBe(1);
		expect(alice!.dealCount).toBe(3);
	});

	it('escapes RFC-4180 CSV values containing commas and quotes', () => {
		const csv = formatPipelineCsv([
			{
				path: 'Deals/Quoted.md',
				title: 'Acme, "West" Deal',
				account: 'Acme, Inc.',
				owner: 'Alice',
				stage: 'Proposal',
				amount: 12000,
				probability: 60,
				weightedAmount: 7200,
				nextFollowUp: '2026-12-05',
				closeDate: '2026-12-30',
				urgency: 'due-soon',
				daysUntilFollowUp: 3,
				interactionCount: 1,
				lastInteraction: null,
			},
		]);
		expect(csv).toContain('"Acme, ""West"" Deal","Acme, Inc."');
	});

	it('parses currency-formatted string amounts cleanly', () => {
		const report = buildCrmPipelineBoard({
			records: [SAMPLE_DEALS[1]!],
			referenceDateIso: '2026-12-02',
		});
		expect(report.totalGrossPipeline).toBe(15000);
		expect(report.totalWeightedRevenue).toBe(9000);
	});

	it('handles empty deal list gracefully', () => {
		const report = buildCrmPipelineBoard({ records: [] });
		expect(report.scannedDeals).toBe(0);
		expect(report.totalGrossPipeline).toBe(0);
		expect(report.winRatePercent).toBe(0);
		expect(report.stages.length).toBe(5);
	});

	it('excludes Closed Lost deals from revenue forecast', () => {
		const proRep = buildCrmPipelineBoard({
			records: [SAMPLE_DEALS[4]!],
			isPro: true,
		});
		expect(proRep.forecast).toEqual([]);
	});

	it('builds forecast directly via buildRevenueForecast helper', () => {
		const proRep = buildCrmPipelineBoard({ records: SAMPLE_DEALS, isPro: true });
		const cards = proRep.stages.flatMap((s) => s.cards);
		const rows = buildRevenueForecast(cards);
		expect(rows.length).toBe(2);
	});

	it('includes stage rollup table in Markdown summary', () => {
		const report = buildCrmPipelineBoard({ records: SAMPLE_DEALS, isPro: true });
		expect(report.markdownSummary).toContain('## Stage Rollups');
		expect(report.markdownSummary).toContain('## Revenue Forecast');
	});

	it('applies .base YAML viewName and folder filter inside buildCrmPipelineBoard', () => {
		const report = buildCrmPipelineBoard({
			records: SAMPLE_DEALS,
			baseYaml: 'name: Enterprise Q4\nfilters:\n  - file.inFolder("Deals")\n  - file.hasTag("enterprise")',
			referenceDateIso: '2026-12-02',
		});
		expect(report.viewName).toBe('Enterprise Q4');
		expect(report.scannedDeals).toBe(1);
	});

	it('parses shorthand amounts, percent probabilities, wikilink accounts, nested tags, and rejects invalid dates', () => {
		const deal: CrmDealNote = {
			path: 'Deals/Euro-Expansion.md',
			title: 'Euro-Expansion',
			folder: 'Deals',
			tags: ['crm/emea'],
			properties: {
				account: '[[Accounts/Nordic Cloud|Nordic Cloud]]',
				owner: '[[Team/Sven]]',
				stage: 'Negotiation',
				amount: '€45k',
				probability: '75%',
				next_followup: '2026-02-30',
				close_date: '2026-12-20',
			},
		};
		const report = buildCrmPipelineBoard({
			records: [deal],
			scopeTag: 'crm',
			referenceDateIso: '2026-12-02',
			isPro: true,
		});
		expect(report.scannedDeals).toBe(1);
		expect(report.totalGrossPipeline).toBe(45000);
		expect(report.totalWeightedRevenue).toBe(33750);
		const card = report.stages.flatMap((s) => s.cards)[0]!;
		expect(card.account).toBe('Nordic Cloud');
		expect(card.owner).toBe('Sven');
		expect(card.urgency).toBe('missing-followup');
	});
});
