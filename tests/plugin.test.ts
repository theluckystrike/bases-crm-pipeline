import { describe, expect, it, vi } from 'vitest';
import { App } from 'obsidian';
import BasesCrmPipelinePlugin from '../src/main';
import { buildCrmPipelineBoard } from '../src/engine';
import { renderCrmPipelineReport } from '../src/modal';
import { DEFAULT_SETTINGS, normalizeSettings } from '../src/settings';
import { isPro, MONTHLY_SPONSOR_URL, ONE_TIME_SPONSOR_URL } from '../src/pro';
import { PRO_VALUE_HEADLINE } from '../src/license/pro-value-card';
import manifest from '../manifest.json';

describe('BasesCrmPipelinePlugin lifecycle', () => {
	it('normalizes settings safely within bounds', () => {
		expect(normalizeSettings(null)).toEqual(DEFAULT_SETTINGS);
		const normalized = normalizeSettings({
			stagesCsv: '  Discovery, Demo, Won  ',
			currencySymbol: 'EUR ',
			dueSoonDays: 99,
			maxDeals: 99999,
			exportFolder: '  Sales/Exports  ',
		});
		expect(normalized.stagesCsv).toBe('Discovery, Demo, Won');
		expect(normalized.currencySymbol).toBe('EUR');
		expect(normalized.dueSoonDays).toBe(30);
		expect(normalized.maxDeals).toBe(5000);
		expect(normalized.exportFolder).toBe('Sales/Exports');
	});

	it('loads and unloads cleanly with Free Pro state', async () => {
		const app = new App();
		const plugin = new BasesCrmPipelinePlugin(app, manifest);
		await plugin.onload();
		expect(plugin.pro).not.toBeNull();
		expect(isPro()).toBe(false);
		expect(plugin.settings.stageProperty).toBe('stage');
		plugin.onunload();
		expect(plugin.pro).toBeNull();
		expect(plugin.openModals.size).toBe(0);
	});

	it('evaluates an empty vault without throwing', async () => {
		const app = new App();
		const plugin = new BasesCrmPipelinePlugin(app, manifest);
		await plugin.onload();
		const report = await plugin.evaluateCurrentVault();
		expect(report.scannedDeals).toBe(0);
		expect(report.stages.length).toBe(5);
		plugin.onunload();
	});

	it('exposes the live GitHub Sponsors native tier URLs and 278+ catalog copy', () => {
		expect(ONE_TIME_SPONSOR_URL).toBe(
			'https://github.com/sponsors/theluckystrike/sponsorships?tier_id=690565',
		);
		expect(MONTHLY_SPONSOR_URL).toBe(
			'https://github.com/sponsors/theluckystrike/sponsorships?tier_id=690564',
		);
		expect(PRO_VALUE_HEADLINE).toContain('278+');
	});

	it('renders accessible landmarks and supports keyboard open and stage moves', () => {
		const report = buildCrmPipelineBoard({
			records: [
				{
					path: 'Deals/Acme.md',
					title: 'Acme Expansion',
					folder: 'Deals',
					tags: ['crm'],
					properties: { stage: 'Lead', amount: 12000, probability: 25, owner: 'Alex', account: 'Acme' },
					body: '',
				},
			],
			stages: ['Lead', 'Qualified', 'Won'],
			stageProbabilities: { Lead: 25, Qualified: 50, Won: 100 },
			scopeFolder: '',
			scopeTag: '',
			stageProperty: 'stage',
			amountProperty: 'amount',
			probabilityProperty: 'probability',
			followUpProperty: 'next_follow_up',
			closeDateProperty: 'close_date',
			ownerProperty: 'owner',
			accountProperty: 'account',
			referenceDateIso: '2026-12-06',
			dueSoonDays: 3,
			currencySymbol: '$',
			isPro: false,
		});

		const host = document.createElement('div');
		const onMoveDeal = vi.fn();
		const onOpenDeal = vi.fn();
		renderCrmPipelineReport(host, report, { onMoveDeal, onOpenDeal });

		expect(host.querySelector('[role="region"][aria-label="CRM pipeline summary"]')).not.toBeNull();
		expect(host.querySelector('[role="region"][aria-label="Deal pipeline stages"]')).not.toBeNull();
		expect(host.querySelector('[role="group"][aria-label="Lead stage, 1 deal"]')).not.toBeNull();

		const titleBtn = host.querySelector('.bcp-card-title') as HTMLElement | null;
		expect(titleBtn?.getAttribute('role')).toBe('button');
		expect(titleBtn?.getAttribute('tabindex')).toBe('0');
		titleBtn?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
		expect(onOpenDeal).toHaveBeenCalledWith('Deals/Acme.md');

		const card = host.querySelector('.bcp-card') as HTMLElement | null;
		expect(card?.getAttribute('tabindex')).toBe('0');
		card?.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
		expect(onMoveDeal).toHaveBeenCalledWith('Deals/Acme.md', 'Qualified');
	});

	it('recovers gracefully when cachedRead fails for a deal note', async () => {
		const app = new App();
		const plugin = new BasesCrmPipelinePlugin(app, manifest);
		await plugin.onload();

		const file = {
			path: 'Deals/Broken.md',
			basename: 'Broken',
			parent: { path: 'Deals' },
		} as never;
		vi.spyOn(app.vault, 'getMarkdownFiles').mockReturnValue([file]);
		vi.spyOn(app.metadataCache, 'getFileCache').mockReturnValue({
			frontmatter: { stage: 'Lead', amount: 5000 },
		} as never);
		vi.spyOn(app.vault, 'cachedRead').mockRejectedValue(new Error('Disk read error'));

		const records = await plugin.collectDealRecords();
		expect(records).toHaveLength(1);
		expect(records[0]?.body).toBe('');
		plugin.onunload();
	});
});
