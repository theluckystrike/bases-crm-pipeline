import { PluginSettingTab, type App, type Setting, type SettingDefinitionItem } from 'obsidian';
import { helloSettingItems } from './hello/settings';
import {
	proNoticeKind,
	renderProValueCard,
	sponsorsSettingItemsWithWhatPro,
} from './license/github-obsidian';
import { FREE_MAX_DEALS, PRO_MAX_DEALS } from './engine';
import type BasesCrmPipelinePlugin from './main';
import { PLUGIN_ID, PRO_UI } from './pro';

export interface BasesCrmPipelineSettings {
	stagesCsv: string;
	stageProbabilitiesCsv: string;
	stageProperty: string;
	amountProperty: string;
	probabilityProperty: string;
	followUpProperty: string;
	closeDateProperty: string;
	ownerProperty: string;
	accountProperty: string;
	currencySymbol: string;
	dueSoonDays: number;
	scopeFolder: string;
	scopeTag: string;
	maxDeals: number;
	exportFolder: string;
}

export const DEFAULT_SETTINGS: BasesCrmPipelineSettings = {
	stagesCsv: 'Lead, Qualified, Proposal, Negotiation, Closed Won',
	stageProbabilitiesCsv: 'Lead=15, Qualified=35, Proposal=60, Negotiation=80, Closed Won=100',
	stageProperty: 'stage',
	amountProperty: 'amount',
	probabilityProperty: 'probability',
	followUpProperty: 'next_followup',
	closeDateProperty: 'close_date',
	ownerProperty: 'owner',
	accountProperty: 'account',
	currencySymbol: '$',
	dueSoonDays: 3,
	scopeFolder: '',
	scopeTag: '',
	maxDeals: FREE_MAX_DEALS,
	exportFolder: 'CRM-Exports',
};

export function normalizeSettings(
	raw: Partial<BasesCrmPipelineSettings> | null | undefined,
): BasesCrmPipelineSettings {
	const rawDue = Number(raw?.dueSoonDays);
	const dueSoonDays = Number.isFinite(rawDue)
		? Math.max(1, Math.min(30, Math.round(rawDue)))
		: DEFAULT_SETTINGS.dueSoonDays;

	const rawMax = Number(raw?.maxDeals);
	const maxDeals = Number.isFinite(rawMax)
		? Math.max(10, Math.min(PRO_MAX_DEALS, Math.round(rawMax)))
		: DEFAULT_SETTINGS.maxDeals;

	const pick = (v: unknown, fallback: string): string =>
		typeof v === 'string' && v.trim() ? v.trim() : fallback;

	return {
		stagesCsv: pick(raw?.stagesCsv, DEFAULT_SETTINGS.stagesCsv),
		stageProbabilitiesCsv: pick(raw?.stageProbabilitiesCsv, DEFAULT_SETTINGS.stageProbabilitiesCsv),
		stageProperty: pick(raw?.stageProperty, DEFAULT_SETTINGS.stageProperty),
		amountProperty: pick(raw?.amountProperty, DEFAULT_SETTINGS.amountProperty),
		probabilityProperty: pick(raw?.probabilityProperty, DEFAULT_SETTINGS.probabilityProperty),
		followUpProperty: pick(raw?.followUpProperty, DEFAULT_SETTINGS.followUpProperty),
		closeDateProperty: pick(raw?.closeDateProperty, DEFAULT_SETTINGS.closeDateProperty),
		ownerProperty: pick(raw?.ownerProperty, DEFAULT_SETTINGS.ownerProperty),
		accountProperty: pick(raw?.accountProperty, DEFAULT_SETTINGS.accountProperty),
		currencySymbol: pick(raw?.currencySymbol, DEFAULT_SETTINGS.currencySymbol),
		dueSoonDays,
		scopeFolder: typeof raw?.scopeFolder === 'string' ? raw.scopeFolder.trim() : '',
		scopeTag: typeof raw?.scopeTag === 'string' ? raw.scopeTag.trim() : '',
		maxDeals,
		exportFolder: pick(raw?.exportFolder, DEFAULT_SETTINGS.exportFolder),
	};
}

export class BasesCrmPipelineSettingTab extends PluginSettingTab {
	private plugin: BasesCrmPipelinePlugin;

	constructor(app: App, plugin: BasesCrmPipelinePlugin) {
		super(app, plugin);
		this.plugin = plugin;
	}

	getSettingDefinitions(): SettingDefinitionItem[] {
		return [
			...(this.plugin.hello ? helloSettingItems(this.plugin.hello) : []),
			{
				name: 'CRM pipeline defaults',
				items: [
					{
						name: 'Pipeline stages',
						desc: 'Comma-separated deal stages displayed from left to right.',
						control: {
							type: 'text',
							key: 'stagesCsv',
							placeholder: 'Lead, Qualified, Proposal, Negotiation, Closed Won',
						},
					},
					{
						name: 'Default stage probabilities',
						desc: 'Comma-separated stage=percent weights used when a deal omits probability.',
						control: {
							type: 'text',
							key: 'stageProbabilitiesCsv',
							placeholder: 'Lead=15, Qualified=35, Proposal=60, Negotiation=80, Closed Won=100',
						},
					},
					{
						name: 'Stage property',
						desc: 'Frontmatter property holding each deal stage.',
						control: { type: 'text', key: 'stageProperty', placeholder: 'stage' },
					},
					{
						name: 'Amount property',
						desc: 'Frontmatter property holding deal value.',
						control: { type: 'text', key: 'amountProperty', placeholder: 'amount' },
					},
					{
						name: 'Follow-up date property',
						desc: 'Frontmatter ISO date property (YYYY-MM-DD) for next follow-up alerts.',
						control: { type: 'text', key: 'followUpProperty', placeholder: 'next_followup' },
					},
					{
						name: 'Currency symbol',
						desc: 'Currency prefix rendered in pipeline rollups and forecasts.',
						control: { type: 'text', key: 'currencySymbol', placeholder: '$' },
					},
					{
						name: 'Due-soon alert window (days)',
						desc: 'Days ahead to flag upcoming follow-ups.',
						control: { type: 'text', key: 'dueSoonDays', placeholder: '3' },
					},
					{
						name: 'Scope folder',
						desc: 'Optional folder prefix limiting scanned deal notes.',
						control: { type: 'text', key: 'scopeFolder', placeholder: 'Deals' },
					},
					{
						name: 'Scope tag',
						desc: 'Optional tag filter without the leading hash.',
						control: { type: 'text', key: 'scopeTag', placeholder: 'crm' },
					},
					{
						name: 'Export folder',
						desc: 'Vault folder where Pro writes CSV snapshots and revenue forecast reports.',
						control: { type: 'text', key: 'exportFolder', placeholder: 'CRM-Exports' },
					},
				],
			},
			{
				name: 'Pro catalog value',
				visible: () => !this.plugin.pro || proNoticeKind(this.plugin.pro) === 'pitch',
				render: (setting: Setting) => {
					setting.settingEl.empty();
					renderProValueCard(setting.settingEl, {
						pluginId: PLUGIN_ID,
						surface: 'settings',
						detail: PRO_UI.proSummary,
					});
				},
			},
			...(this.plugin.pro
				? sponsorsSettingItemsWithWhatPro(this.plugin.pro, PRO_UI, () => this.plugin.openWhatPro())
				: []),
		];
	}

	getControlValue(key: string): unknown {
		const val = (this.plugin.settings as unknown as Record<string, unknown>)[key];
		if (key === 'dueSoonDays' || key === 'maxDeals') return typeof val === 'number' ? String(val) : '';
		return val;
	}

	async setControlValue(key: string, value: unknown): Promise<void> {
		if (typeof value === 'string') {
			if (key === 'stagesCsv') this.plugin.settings.stagesCsv = value;
			else if (key === 'stageProbabilitiesCsv') this.plugin.settings.stageProbabilitiesCsv = value;
			else if (key === 'stageProperty') this.plugin.settings.stageProperty = value;
			else if (key === 'amountProperty') this.plugin.settings.amountProperty = value;
			else if (key === 'followUpProperty') this.plugin.settings.followUpProperty = value;
			else if (key === 'currencySymbol') this.plugin.settings.currencySymbol = value;
			else if (key === 'scopeFolder') this.plugin.settings.scopeFolder = value;
			else if (key === 'scopeTag') this.plugin.settings.scopeTag = value;
			else if (key === 'exportFolder') this.plugin.settings.exportFolder = value;
			else if (key === 'dueSoonDays') this.plugin.settings.dueSoonDays = Number(value);
		}
		this.plugin.settings = normalizeSettings(this.plugin.settings);
		await this.plugin.saveSettings();
	}
}
