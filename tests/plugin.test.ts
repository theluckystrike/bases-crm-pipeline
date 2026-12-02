import { describe, expect, it } from 'vitest';
import { App } from 'obsidian';
import BasesCrmPipelinePlugin from '../src/main';
import { DEFAULT_SETTINGS, normalizeSettings } from '../src/settings';
import { isPro, MONTHLY_SPONSOR_URL, ONE_TIME_SPONSOR_URL } from '../src/pro';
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

	it('exposes the live GitHub Sponsors native tier URLs', () => {
		expect(ONE_TIME_SPONSOR_URL).toBe(
			'https://github.com/sponsors/theluckystrike/sponsorships?tier_id=690565',
		);
		expect(MONTHLY_SPONSOR_URL).toBe(
			'https://github.com/sponsors/theluckystrike/sponsorships?tier_id=690564',
		);
	});
});
