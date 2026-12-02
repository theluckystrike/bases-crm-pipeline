import type { App } from 'obsidian';
import type { SponsorsManager } from './license/index';
import {
	showWhatProAdds,
	type WhatProDemoFeature,
	type WhatProModal,
} from './license/github-obsidian';
import { buildCrmPipelineBoard, type CrmDealNote } from './engine';
import { PRO_UI, SPONSORS } from './pro';
import { PRO_FEATURES } from './pro-features';

const SAMPLE_DEALS: CrmDealNote[] = [
	{
		path: 'Deals/Northwind-Annual.md',
		title: 'Northwind-Annual',
		folder: 'Deals',
		tags: ['crm'],
		properties: {
			account: 'Northwind Labs',
			owner: 'Alice',
			stage: 'Negotiation',
			amount: 24000,
			probability: 80,
			next_followup: '2026-12-01',
			close_date: '2026-12-18',
		},
	},
	{
		path: 'Deals/Contoso-Pilot.md',
		title: 'Contoso-Pilot',
		folder: 'Deals',
		tags: ['crm'],
		properties: {
			account: 'Contoso Health',
			owner: 'Bob',
			stage: 'Proposal',
			amount: 15000,
			probability: 60,
			next_followup: '2026-12-04',
			close_date: '2027-01-15',
		},
	},
];

function demoText(el: HTMLElement, label: string, body: string): void {
	el.createEl('p', { text: label, cls: 'setting-item-description' });
	el.createEl('pre', { text: body });
}

const DEMOS: Record<string, WhatProDemoFeature['demo']> = {
	'large-pipeline-scans': (el) => {
		demoText(
			el,
			'Scale your local CRM across thousands of accounts and opportunities.',
			'Free limit: 150 deals | Pro limit: 5,000 deals',
		);
	},
	'revenue-forecast': (el) => {
		const report = buildCrmPipelineBoard({
			records: SAMPLE_DEALS,
			referenceDateIso: '2026-12-02',
			isPro: true,
		});
		const lines = report.forecast.map(
			(f) => `${f.month}: committed=$${f.committedAmount} weighted=$${f.weightedAmount} best=$${f.bestCaseAmount}`,
		);
		demoText(el, 'Monthly committed, weighted, and best-case forecast rollups.', lines.join('\n'));
	},
	'csv-forecast-export': (el) => {
		const report = buildCrmPipelineBoard({
			records: SAMPLE_DEALS,
			referenceDateIso: '2026-12-02',
			isPro: true,
		});
		demoText(el, 'RFC-4180 CSV snapshot ready for vault write-back.', report.csvContent);
	},
};

export function whatProFeatures(): WhatProDemoFeature[] {
	return PRO_FEATURES.map((f) => ({
		...f,
		demo: DEMOS[f.id] ?? ((el: HTMLElement) => void el.createEl('p', { text: f.line })),
	}));
}

export function openWhatPro(
	app: App,
	pro: SponsorsManager | null,
	pluginId: string,
	pluginName: string,
): WhatProModal {
	return showWhatProAdds(
		app,
		pro,
		{
			pluginId,
			pluginName,
			features: whatProFeatures(),
			priceText: PRO_UI.priceText,
		},
		SPONSORS,
	);
}
