import { Modal, Notice, type App } from 'obsidian';
import {
	FREE_MAX_DEALS,
	type CrmPipelineReport,
} from './engine';
import type BasesCrmPipelinePlugin from './main';
import {
	FORECAST_PRO_LEAD,
	isPro,
	LARGE_PIPELINE_PRO_LEAD,
	proNotice,
} from './pro';

export interface CrmBoardCallbacks {
	onMoveDeal?: (dealPath: string, targetStage: string) => void;
	onOpenDeal?: (dealPath: string) => void;
}

export function renderCrmPipelineReport(
	parent: HTMLElement,
	report: CrmPipelineReport,
	callbacks?: CrmBoardCallbacks,
): void {
	const cur = report.currencySymbol;
	const kpiGrid = parent.createDiv({ cls: 'bcp-kpi-grid' });
	const kpis: Array<[string, string]> = [
		['Open pipeline', `${cur}${report.totalGrossPipeline.toLocaleString('en-US')}`],
		['Weighted revenue', `${cur}${report.totalWeightedRevenue.toLocaleString('en-US')}`],
		['Closed won', `${cur}${report.closedWonRevenue.toLocaleString('en-US')}`],
		['Win rate', `${report.winRatePercent.toFixed(1)}%`],
		['Overdue follow-ups', String(report.overdueCount)],
		['Due soon', String(report.dueSoonCount)],
	];
	for (const [label, value] of kpis) {
		const card = kpiGrid.createDiv({ cls: 'bcp-kpi-card' });
		card.createDiv({ text: label, cls: 'bcp-kpi-label' });
		card.createDiv({ text: value, cls: 'bcp-kpi-value' });
	}

	const colsEl = parent.createDiv({ cls: 'bcp-columns' });
	for (const st of report.stages) {
		const col = colsEl.createDiv({ cls: 'bcp-column' });
		const header = col.createDiv({ cls: 'bcp-column-header' });
		header.createSpan({ text: st.stage, cls: 'bcp-column-title' });
		header.createSpan({
			text: `${st.dealCount} (${cur}${st.weightedAmount.toLocaleString('en-US')})`,
			cls: 'bcp-stage-rollup',
		});

		const list = col.createDiv({ cls: 'bcp-card-list' });
		if (callbacks?.onMoveDeal) {
			list.addEventListener('dragover', (evt) => {
				evt.preventDefault();
				col.addClass('bcp-column-drop-target');
			});
			list.addEventListener('dragleave', () => {
				col.removeClass('bcp-column-drop-target');
			});
			list.addEventListener('drop', (evt) => {
				evt.preventDefault();
				col.removeClass('bcp-column-drop-target');
				const path = evt.dataTransfer?.getData('text/plain');
				if (path) callbacks.onMoveDeal?.(path, st.stage);
			});
		}

		if (st.cards.length === 0) {
			list.createDiv({ text: 'No deals', cls: 'bcp-empty' });
			continue;
		}

		for (const deal of st.cards) {
			const cardEl = list.createDiv({ cls: 'bcp-card' });
			if (callbacks?.onMoveDeal) {
				cardEl.setAttr('draggable', 'true');
				cardEl.addEventListener('dragstart', (evt) => {
					evt.dataTransfer?.setData('text/plain', deal.path);
				});
			}
			const titleEl = cardEl.createDiv({ text: deal.title, cls: 'bcp-card-title' });
			if (callbacks?.onOpenDeal) {
				titleEl.addEventListener('click', () => callbacks.onOpenDeal?.(deal.path));
			}
			cardEl.createDiv({
				text: `${deal.account} | ${cur}${deal.amount.toLocaleString('en-US')} (${deal.probability}%)`,
				cls: 'bcp-card-meta',
			});
			const badges = cardEl.createDiv({ cls: 'bcp-badges' });
			badges.createSpan({ text: deal.owner, cls: 'bcp-badge' });
			if (deal.nextFollowUp) {
				badges.createSpan({
					text: `Follow-up ${deal.nextFollowUp}`,
					cls: `bcp-badge bcp-urgency-${deal.urgency}`,
				});
			}
			if (deal.interactionCount > 0) {
				badges.createSpan({
					text: `${deal.interactionCount} logs`,
					cls: 'bcp-badge',
				});
			}
		}
	}

	if (report.alerts.length > 0) {
		parent.createEl('h4', { text: 'Follow-up due-date alerts', cls: 'bcp-section-title' });
		const alertList = parent.createDiv({ cls: 'bcp-alert-list' });
		for (const alert of report.alerts.slice(0, 8)) {
			const row = alertList.createDiv({ cls: 'bcp-alert-row' });
			row.createSpan({ text: alert.title, cls: 'bcp-alert-title' });
			row.createSpan({ text: alert.owner, cls: 'bcp-badge' });
			row.createSpan({
				text: alert.nextFollowUp || 'Missing date',
				cls: `bcp-badge bcp-urgency-${alert.urgency}`,
			});
		}
	}

	if (report.forecast.length > 0) {
		parent.createEl('h4', { text: 'Monthly revenue forecast (Pro)', cls: 'bcp-section-title' });
		const table = parent.createEl('table', { cls: 'bcp-table' });
		const thead = table.createEl('thead').createEl('tr');
		for (const h of ['Close month', 'Deals', 'Committed', 'Weighted', 'Best case']) {
			thead.createEl('th', { text: h });
		}
		const tbody = table.createEl('tbody');
		for (const row of report.forecast) {
			const tr = tbody.createEl('tr');
			tr.createEl('td', { text: row.month });
			tr.createEl('td', { text: String(row.dealCount) });
			tr.createEl('td', { text: `${cur}${row.committedAmount.toLocaleString('en-US')}` });
			tr.createEl('td', { text: `${cur}${row.weightedAmount.toLocaleString('en-US')}` });
			tr.createEl('td', { text: `${cur}${row.bestCaseAmount.toLocaleString('en-US')}` });
		}
	}
}

export class BasesCrmPipelineModal extends Modal {
	private plugin: BasesCrmPipelinePlugin;
	private showForecast = false;
	private lastReport: CrmPipelineReport | null = null;
	private boardEl: HTMLElement | null = null;

	constructor(app: App, plugin: BasesCrmPipelinePlugin) {
		super(app);
		this.plugin = plugin;
	}

	onOpen(): void {
		this.plugin.openModals.add(this);
		const { contentEl } = this;
		contentEl.empty();
		contentEl.addClass('bcp-modal');

		contentEl.createEl('h2', { text: 'Bases CRM pipeline board' });

		const controls = contentEl.createDiv({ cls: 'bcp-controls' });
		const forecastBtn = controls.createEl('button', { text: 'Revenue forecast (Pro)' });
		forecastBtn.addEventListener('click', () => {
			this.showForecast = !this.showForecast;
			if (this.showForecast && !isPro()) { proNotice(FORECAST_PRO_LEAD); }
			void this.refresh();
		});

		const actions = controls.createDiv({ cls: 'bcp-actions' });
		const copyBtn = actions.createEl('button', { text: 'Copy Markdown' });
		copyBtn.addEventListener('click', () => {
			if (!this.lastReport) return;
			void navigator.clipboard.writeText(this.lastReport.markdownSummary);
			new Notice('Copied CRM pipeline Markdown.');
		});

		const exportBtn = actions.createEl('button', {
			text: 'Export CSV & forecast (Pro)',
			cls: 'mod-cta',
		});
		exportBtn.addEventListener('click', () => {
			if (!this.lastReport) return;
			void this.plugin.exportPipelineToVault(this.lastReport);
		});

		this.boardEl = contentEl.createDiv({ cls: 'bcp-board' });
		void this.refresh();
	}

	private async refresh(): Promise<void> {
		if (!this.boardEl) return;
		this.boardEl.empty();

		if (this.plugin.settings.maxDeals > FREE_MAX_DEALS && !isPro()) { proNotice(LARGE_PIPELINE_PRO_LEAD); }

		const report = await this.plugin.evaluateCurrentVault();
		this.lastReport = report;
		renderCrmPipelineReport(this.boardEl, report, {
			onMoveDeal: (dealPath, targetStage) => {
				void this.plugin.moveDealStage(dealPath, targetStage).then(() => this.refresh());
			},
			onOpenDeal: (dealPath) => {
				void this.app.workspace.openLinkText(dealPath, '', false);
			},
		});
	}

	onClose(): void {
		this.plugin.openModals.delete(this);
		this.contentEl.empty();
	}
}
