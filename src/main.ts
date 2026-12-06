import { Modal, Notice, Plugin, TFile, normalizePath } from 'obsidian';
import type { SponsorsManager } from './license/index';
import { WHAT_PRO_TITLE, createGitHubSponsors } from './license/github-obsidian';
import { setupHello, type HelloController } from './hello/index';
import {
	applyDealStageUpdate,
	buildCrmPipelineBoard,
	formatInteractionCallout,
	parseStageProbabilitiesCsv,
	type CrmDealNote,
	type CrmPipelineReport,
	type InteractionChannel,
} from './engine';
import { BasesCrmPipelineModal, renderCrmPipelineReport } from './modal';
import {
	bindPro,
	bindWhatPro,
	CSV_EXPORT_PRO_LEAD,
	isPro,
	openUpgradePage,
	proNotice,
	resetPro,
	SPONSORS,
	UPGRADE_COMMAND_ID,
	UPGRADE_COMMAND_NAME,
} from './pro';
import {
	BasesCrmPipelineSettingTab,
	DEFAULT_SETTINGS,
	normalizeSettings,
	type BasesCrmPipelineSettings,
} from './settings';
import { openWhatPro } from './what-pro';
import whatsNew from './whats-new.json';

const PRO_TICK_MS = 60 * 60 * 1000;

export default class BasesCrmPipelinePlugin extends Plugin {
	settings: BasesCrmPipelineSettings = { ...DEFAULT_SETTINGS };
	pro: SponsorsManager | null = null;
	hello: HelloController | null = null;
	private settingTab: BasesCrmPipelineSettingTab | null = null;
	readonly openModals = new Set<Modal>();

	async onload(): Promise<void> {
		this.hello = setupHello(this, whatsNew);
		await this.loadSettings();

		const pro = createGitHubSponsors(this.app, this.manifest.id, SPONSORS, this);
		pro.init();
		this.pro = pro;
		bindPro(pro);
		bindWhatPro(() => this.openWhatPro());
		this.register(
			pro.onChange(() => {
				this.settingTab?.update();
			}),
		);

		this.settingTab = new BasesCrmPipelineSettingTab(this.app, this);
		this.addSettingTab(this.settingTab);

		this.addRibbonIcon('briefcase', 'Open CRM pipeline board', () => {
			this.openPipelineModal();
		});

		this.addCommand({
			id: 'open-crm-pipeline-board',
			name: 'Open CRM pipeline board',
			callback: () => {
				this.openPipelineModal();
			},
		});

		this.addCommand({
			id: 'log-crm-interaction-callout',
			name: 'Log CRM interaction callout in active deal',
			callback: () => {
				void this.appendInteractionCalloutToActiveFile('call', 'Follow-up call logged.');
			},
		});

		this.addCommand({
			id: 'copy-crm-pipeline-markdown',
			name: 'Copy CRM pipeline Markdown',
			callback: () => {
				void this.copyCurrentPipelineMarkdown();
			},
		});

		this.addCommand({
			id: 'export-crm-csv-forecast',
			name: 'Export CRM CSV and revenue forecast to vault',
			callback: () => {
				void this.runAndExportPipeline();
			},
		});

		this.addCommand({
			id: UPGRADE_COMMAND_ID,
			name: UPGRADE_COMMAND_NAME,
			callback: () => {
				openUpgradePage('command');
			},
		});

		this.addCommand({
			id: 'what-pro-adds',
			name: WHAT_PRO_TITLE,
			callback: () => {
				this.openWhatPro();
			},
		});

		this.registerMarkdownCodeBlockProcessor('bases-crm-pipeline', async (source, el) => {
			const report = await this.evaluateCurrentVault(source.trim() || undefined);
			renderCrmPipelineReport(el, report);
		});

		this.registerInterval(
			window.setInterval(() => {
				void this.pro?.refresh();
			}, PRO_TICK_MS),
		);
	}

	onunload(): void {
		for (const modal of [...this.openModals]) {
			modal.close();
		}
		this.openModals.clear();
		resetPro();
		this.pro = null;
		this.hello = null;
		this.settingTab = null;
	}

	openWhatPro(): void {
		const modal = openWhatPro(this.app, this.pro, this.manifest.id, this.manifest.name);
		this.openModals.add(modal);
		const origOnClose = modal.onClose.bind(modal);
		modal.onClose = () => {
			this.openModals.delete(modal);
			origOnClose();
		};
	}

	openPipelineModal(): void {
		const modal = new BasesCrmPipelineModal(this.app, this);
		modal.open();
	}

	async collectDealRecords(): Promise<CrmDealNote[]> {
		const files = this.app.vault.getMarkdownFiles();
		const records: CrmDealNote[] = [];
		for (const file of files) {
			const cache = this.app.metadataCache.getFileCache(file);
			const fm = (cache?.frontmatter ?? {}) as Record<string, unknown>;
			if (
				fm[this.settings.stageProperty] === undefined &&
				fm[this.settings.amountProperty] === undefined
			) {
				continue;
			}
			let body = '';
			try {
				body = await this.app.vault.cachedRead(file);
			} catch {
				body = '';
			}
			const rawTags = cache?.tags?.map((t) => t.tag.replace(/^#/, '')) ?? [];
			const fmTags = Array.isArray(fm.tags)
				? fm.tags.map((t) => String(t).replace(/^#/, ''))
				: typeof fm.tags === 'string'
					? [fm.tags.replace(/^#/, '')]
					: [];
			records.push({
				path: file.path,
				title: file.basename,
				folder: file.parent?.path ?? '',
				tags: [...new Set([...rawTags, ...fmTags])],
				properties: fm,
				body,
			});
		}
		return records;
	}

	async evaluateCurrentVault(baseYaml?: string): Promise<CrmPipelineReport> {
		const records = await this.collectDealRecords();
		const stages = this.settings.stagesCsv
			.split(',')
			.map((s) => s.trim())
			.filter(Boolean);
		const stageProbabilities = parseStageProbabilitiesCsv(this.settings.stageProbabilitiesCsv);
		return buildCrmPipelineBoard({
			records,
			baseYaml,
			stages,
			stageProbabilities,
			scopeFolder: this.settings.scopeFolder,
			scopeTag: this.settings.scopeTag,
			stageProperty: this.settings.stageProperty,
			amountProperty: this.settings.amountProperty,
			probabilityProperty: this.settings.probabilityProperty,
			followUpProperty: this.settings.followUpProperty,
			closeDateProperty: this.settings.closeDateProperty,
			ownerProperty: this.settings.ownerProperty,
			accountProperty: this.settings.accountProperty,
			referenceDateIso: new Date().toISOString().slice(0, 10),
			dueSoonDays: this.settings.dueSoonDays,
			currencySymbol: this.settings.currencySymbol,
			isPro: isPro(),
		});
	}

	async moveDealStage(dealPath: string, targetStage: string): Promise<void> {
		const file = this.app.vault.getAbstractFileByPath(dealPath);
		if (!(file instanceof TFile)) return;
		const content = await this.app.vault.read(file);
		const updated = applyDealStageUpdate(content, this.settings.stageProperty, targetStage);
		await this.app.vault.modify(file, updated);
		new Notice(`Moved ${file.basename} to ${targetStage}.`);
	}

	async appendInteractionCalloutToActiveFile(
		channel: InteractionChannel,
		summary: string,
	): Promise<void> {
		const active = this.app.workspace.getActiveFile();
		if (!active) {
			new Notice('Open a deal note first to log an interaction.');
			return;
		}
		const today = new Date().toISOString().slice(0, 10);
		const callout = formatInteractionCallout({ date: today, channel, summary });
		const current = await this.app.vault.read(active);
		await this.app.vault.modify(active, `${current.trimEnd()}\n\n${callout}\n`);
		new Notice(`Logged ${channel} interaction in ${active.basename}.`);
	}

	async copyCurrentPipelineMarkdown(): Promise<void> {
		const report = await this.evaluateCurrentVault();
		try {
			if (!navigator.clipboard?.writeText) {
				throw new Error('Clipboard API unavailable');
			}
			await navigator.clipboard.writeText(report.markdownSummary);
			new Notice('Copied CRM pipeline Markdown.');
		} catch {
			new Notice('Could not copy CRM pipeline Markdown to clipboard.');
		}
	}

	async runAndExportPipeline(): Promise<void> {
		const report = await this.evaluateCurrentVault();
		await this.exportPipelineToVault(report);
	}

	async exportPipelineToVault(report: CrmPipelineReport): Promise<void> {
		if (!isPro()) { proNotice(CSV_EXPORT_PRO_LEAD); return; }
		const folder = normalizePath(this.settings.exportFolder || DEFAULT_SETTINGS.exportFolder);
		if (!this.app.vault.getAbstractFileByPath(folder)) {
			await this.app.vault.createFolder(folder);
		}
		const stamp = new Date().toISOString().slice(0, 10);
		const csvPath = normalizePath(`${folder}/crm-pipeline-${stamp}.csv`);
		const mdPath = normalizePath(`${folder}/crm-forecast-${stamp}.md`);
		await this.writeOrUpdateFile(csvPath, report.csvContent);
		await this.writeOrUpdateFile(mdPath, report.markdownSummary);
		new Notice(`Exported CRM CSV and forecast to ${folder}.`);
	}

	private async writeOrUpdateFile(path: string, content: string): Promise<void> {
		const existing = this.app.vault.getAbstractFileByPath(path);
		if (existing && 'extension' in existing) {
			await this.app.vault.modify(existing as never, content);
		} else {
			await this.app.vault.create(path, content);
		}
	}

	async loadSettings(): Promise<void> {
		const loaded = (await this.loadData()) as Partial<BasesCrmPipelineSettings> | null;
		this.settings = normalizeSettings(loaded);
	}

	async saveSettings(): Promise<void> {
		await this.saveData(this.settings);
	}
}

export const NOTEMODS_TIER2_META = { cutoff: '2026-12-04T00:00:00Z', oneTimeTier: 690565, monthlyTier: 690564, oneTimeUsd: 29, monthlyUsd: 9 };
