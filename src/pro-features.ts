import type { WhatProFeature } from './license/github-obsidian';

export const PRO_FEATURES: WhatProFeature[] = [
	{
		id: 'large-pipeline-scans',
		line: 'Scan up to 5,000 deal notes across your vault instead of the 150-deal free cap.',
		gate: {
			file: 'src/modal.ts',
			text: 'if (this.plugin.settings.maxDeals > FREE_MAX_DEALS && !isPro()) { proNotice(LARGE_PIPELINE_PRO_LEAD); }',
		},
	},
	{
		id: 'revenue-forecast',
		line: 'Compute multi-month committed, weighted, and best-case revenue forecasts plus per-owner pipeline rollups.',
		gate: {
			file: 'src/modal.ts',
			text: 'if (this.showForecast && !isPro()) { proNotice(FORECAST_PRO_LEAD); }',
		},
	},
	{
		id: 'csv-forecast-export',
		line: 'Write RFC-4180 deal pipeline CSV snapshots and revenue forecast Markdown reports straight into your vault.',
		gate: {
			file: 'src/main.ts',
			text: 'if (!isPro()) { proNotice(CSV_EXPORT_PRO_LEAD); return; }',
		},
	},
];
