# Bases CRM Pipeline

Bases CRM Pipeline turns Obsidian Bases `.base` files and deal frontmatter into a dedicated sales pipeline board inside your vault. You track weighted revenue across deal stages, catch overdue follow-ups before accounts go cold, and log interaction callouts straight into each deal note. Every rollup and forecast runs locally in memory with zero cloud syncing and zero telemetry.

<img src="https://raw.githubusercontent.com/theluckystrike/bases-crm-pipeline/HEAD/docs/bases-crm-pipeline.gif" alt="Bases CRM Pipeline board cycling through weighted stage rollups, follow-up due alerts, and Pro monthly revenue forecasts" width="720">

## Features

### Weighted deal stages over Bases files

<img src="https://raw.githubusercontent.com/theluckystrike/bases-crm-pipeline/HEAD/docs/crm-pipeline-board.png" alt="Bases CRM Pipeline board showing Qualified, Proposal, Negotiation, and Closed Won stages with weighted revenue totals" width="720">

Spreadsheets and flat property tables hide pipeline risk. You can see twenty active deals in a list and still miss how much weighted revenue sits in Proposal versus Negotiation.

Bases CRM Pipeline reads your `.base` YAML filters or folder and tag scopes right inside Obsidian. It groups deal notes into ordered stage columns, calculates gross pipeline value, multiplies every deal by its close probability or stage default weight, and displays live win-rate metrics across the top bar. Dragging a card into a new column updates the note's YAML frontmatter automatically.

The free MIT core supports up to 150 deals, drag-and-drop stage moves, custom stage probabilities, live `bases-crm-pipeline` code block embeds, and one-click Markdown report copy.

### Follow-up due-date alerts and interaction timeline callouts

<img src="https://raw.githubusercontent.com/theluckystrike/bases-crm-pipeline/HEAD/docs/crm-followup-alerts.png" alt="Bases CRM Pipeline follow-up alert queue listing overdue, due-today, and due-soon deals alongside recent interaction logs" width="720">

Good deals die from missed follow-ups, not bad proposals. Digging through dozens of account notes every morning to find who needs a callback wastes your best selling hours.

The alert engine compares each open deal's `next_followup` ISO date against today and ranks every urgent account by overdue status and weighted dollar value. It flags overdue, due-today, due-soon, and missing-followup deals in one clean queue while ignoring closed deals. Alongside alerts, the plugin parses dated interaction logs from your note body and lets you append formatted Obsidian callouts with one command so call, email, demo, and meeting history stays readable in plain Markdown.

### Monthly revenue forecasts and Pro CSV export

<img src="https://raw.githubusercontent.com/theluckystrike/bases-crm-pipeline/HEAD/docs/crm-revenue-forecast.png" alt="Bases CRM Pipeline Pro monthly revenue forecast table showing committed, weighted, and best-case close-month totals" width="720">

Solo founders and consultants need clean monthly numbers for cash-flow planning, and larger teams need owner-level rollups they can share outside Obsidian.

NoteMods Pro raises the scan ceiling from 150 deals to 5,000 deal notes across your vault. Pro adds a multi-month revenue forecast grouped by close month with committed, weighted, and best-case columns, plus per-owner pipeline rollups with overdue counts. You can also write RFC-4180 CSV snapshots and forecast Markdown reports directly into your vault export folder.

## Install

Install Bases CRM Pipeline directly from Obsidian or through BRAT while the community directory review completes.

1. Open Settings, go to Community plugins, and disable Restricted mode if prompted.
2. Search for Bases CRM Pipeline, select Install, and toggle Enable.
3. For early access through BRAT, add `theluckystrike/bases-crm-pipeline` in BRAT settings and enable the plugin.
4. Check the [NoteMods quick install guide](https://notemods.com/install-now/) if you want a walkthrough.

## Usage

Open the command palette and run `Open CRM pipeline board`, or select the briefcase icon in the left ribbon. The workbench scans matching deal notes and renders six KPI cards above your stage columns.

Drag any deal card across columns to update its stage property in YAML frontmatter, or select a card title to jump straight into the note. Run `Log CRM interaction callout in active deal` from the command palette to append a dated `> [!info]` interaction entry to the active deal note. Select `Copy Markdown` to grab a formatted pipeline summary, or use Pro's `Export CSV & forecast (Pro)` button to save `.csv` and `.md` files into your vault.

You can embed a live pipeline board inside any dashboard note with a `bases-crm-pipeline` code fence. Pass `.base` filter lines inside the fence to scope that specific embed.

```bases-crm-pipeline
name: Q4 Enterprise Pipeline
filters:
  - file.inFolder("Deals")
  - file.hasTag("crm")
```

## Settings

Open Settings and select Bases CRM Pipeline to map your frontmatter properties and stage weights. Pipeline stages defines the ordered comma-separated column names from left to right, and Default stage probabilities maps `Stage=Percent` weights whenever a deal omits an explicit probability field. Stage property, Amount property, and Follow-up date property let you match any existing frontmatter schema without renaming keys.

Currency symbol sets the prefix shown across KPIs, stage headers, and revenue forecasts, while Due-soon alert window defines how many days ahead upcoming follow-ups appear in the alert queue. Scope folder and Scope tag narrow which vault notes load onto the pipeline board, and Export folder sets the vault directory where Pro writes CSV snapshots and forecast reports.

## FAQ

### Does Bases CRM Pipeline modify my notes without asking

No. Reading deal frontmatter, computing weighted rollups, and checking follow-up dates are strictly read-only. The plugin only edits a note when you drag a deal to a new stage column or run the command to append an interaction callout.

### Can I keep my own frontmatter property names

Yes. Every core field (`stage`, `amount`, `probability`, `next_followup`, `close_date`, `owner`, and `account`) can be remapped in Settings or overridden inside a `.base` code block.

### How does the Pro revenue forecast calculate committed revenue

Deals in `Closed Won` or open deals with a close probability of 80 percent or higher roll into the Committed column for their close month. Weighted sums each deal's weighted value, and Best Case totals all non-lost deals scheduled in that month.

### What is included in Free vs NoteMods Pro

The free MIT core handles daily pipeline boards up to 150 deals with zero account required. NoteMods Pro costs $29 once (Tier 2, next $49, final $79) or $9 a month, and one sponsorship turns on Pro across every NoteMods plugin.

- [Sponsor $29 once on GitHub Sponsors](https://github.com/sponsors/theluckystrike/sponsorships?tier_id=690565) for lifetime Tier 2 Pro access.
- [Sponsor $9 a month on GitHub Sponsors](https://github.com/sponsors/theluckystrike/sponsorships?tier_id=690564) for monthly Pro access.

## Payment, account and network

The core features are free. Pro features need a GitHub Sponsors sponsorship of theluckystrike: $9 a month or more, or $29 once. A total payment of $29 meets the payment requirement for Pro without further payment. Sign-in and the checks below still apply. Your notes stay readable and editable with or without Pro.

[One payment turns on Pro in every NoteMods plugin](https://notemods.com/pro/).

GitHub handles the payment. Sponsor at https://notemods.com/pro/go?p=bases-crm-pipeline&s=readme. You need no account for the free features. Pro needs the GitHub account that sponsors.

Until you select "Sign in with GitHub" in the settings, Bases CRM Pipeline makes no network requests. Sign in uses the GitHub device flow. Bases CRM Pipeline sends its public client ID and the scope `read:user` to `https://github.com/login/device/code` and shows you a code. While you enter the code at https://github.com/login/device, it asks `https://github.com/login/oauth/access_token` every few seconds to check the sign-in status. The scope permits profile reads only. GitHub needs this access to show the sponsorship tier. It grants no repository scope and no write access.

After sign in, Bases CRM Pipeline sends one query to `https://api.github.com/graphql`. It checks if the signed-in account sponsors theluckystrike. It asks for the tier and the total payment to theluckystrike. The plugin reuses a successful check for 7 days. Failed checks can retry after 6 hours. Select Refresh to request an earlier check. It sends no note content, file names or other vault data, and it has no telemetry.

After a successful check, Pro can work offline for up to 14 days. Sign out or a negative sponsorship answer turns Pro off. The plugin stores the GitHub token through the secret storage API of Obsidian. It does not put the token in its saved settings or its local sponsorship data. The local storage of this device keeps your GitHub login, the tier and the time of the last check. Sign out clears the token. You can also revoke the access in your GitHub settings, under Applications.

## Support

Report bugs or request CRM metrics on the [Bases CRM Pipeline GitHub repository](https://github.com/theluckystrike/bases-crm-pipeline/issues). You can also browse the full [NoteMods documentation](https://notemods.com/docs/bases-crm-pipeline/) and starter vault templates at [notemods.com](https://notemods.com/starter-vault/).
