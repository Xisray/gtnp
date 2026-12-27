# GTNP implementation checklist

Build the GTN browser first, then add item acquisition and profit estimates. Use the existing SWTOR components throughout. Each stage ends with a check that can be performed before moving on.

[Published site](https://xisray.github.io/gtnp/) · [URL contract, build and data limitations](docs/market.md)

The market uses @tanstack/react-virtual for continuous scrolling with sticky controls, column headers and item icons. CSV includes all matching rows.

## Confirmed decisions

- [x] Group professions by skill type, use Market for Price, keep only the eight requested ranges, show cell and column tooltips and move the summary into the header.

- [x] Add profession filters, paired numeric bounds, ordered multi-sort, full-row navigation and item icons in tooltips. Align text left and numbers right in cells and headers.

- [x] Hide technical IDs and FQNs in the UI and exports. Keep internal identifiers for matching, search and navigation.

- [x] Host GTNP on GitHub Pages.
- [x] Offer All servers or one specific server in the market table.
- [x] Use Market only, before fees, with normal mission successes only.
- [x] Remove `LanguageSelector` and keep the interface and game data in English only.

## 1. Confirm the data and navigation contracts

- [x] Review the [data models](docs/gtn-models.md) and [sample item](docs/gtn-example.json) against the GTN and Crew Skills pages.
- [x] Check that the published GitHub Pages origin can fetch each Jedipedia endpoint from the browser. Identify any blocked requests before choosing a data delivery strategy.
- [x] Define the URL query parameters for every filter and the active sort column and direction. Document defaults, allowed values and how to handle invalid links.
- [x] Keep item, recipe and mission IDs as strings. Use the item ID for links and table row keys.
- [x] Define how the UI displays missing values, zero values and unavailable calculations.

**Check** — A shared URL identifies the same market view and item on a fresh page load.

## 2. Load and normalize Jedipedia data

- [x] Load the server index, snapshot timestamps, item names, categories and subcategories. Resolve the current patch for crew data and the header.
- [x] Load server listings and sales-only records. Support the All servers summary and preserve each server's snapshot time.
- [x] Map the source fields to [GTN models](src/models/gtn.ts). Keep prices per unit and distinguish a missing listing from zero sales.
- [x] Resolve item icons and FQNs. Keep an item searchable by ID when its name or icon is missing.
- [x] Load item history on demand using the ID suffix. Decode each period into time, low, high, median and sold units.
- [x] Handle loading, empty results, partial data and failed requests. Prevent stale responses from replacing the current server or item.

**Check** — Compare a listed item, a sales-only item and an item with missing metadata against Jedipedia. Verify the same item on two servers.

## 3. Connect the GTN table to the URL

- [x] Use `/` for the table and `/$id` for the same table with the item modal open. Keep the query string when opening or closing the modal.
- [x] Match the Vite base and router base path to the GitHub Pages URL. For a project site, use the repository path so an item opens at `/<repo>/<id>`. See the [Vite deployment guide](https://vite.dev/guide/static-deploy.html#github-pages).
- [x] Plan direct entry and refresh for item URLs. Evaluate a custom `404.html` fallback that loads the app at the requested path and preserves the query string. Check the HTTP status and asset paths on GitHub Pages. See [GitHub Pages custom 404 pages](https://docs.github.com/en/pages/getting-started-with-github-pages/creating-a-custom-404-page-for-your-github-pages-site).
- [x] Replace the sample rows and hard-coded options in `App.tsx` with normalized data. Reuse `Header`, `Logo`, `Choice`, `Input`, `Checkbox`, `ClearButton` and `Button`.
- [x] Connect server, category and subcategory, name/FQN/ID search, price bounds and recent sales filters to the URL. Match the available controls to the GTN page.
- [x] Replace the duplicate server controls with one `Choice` for All servers or a single server. Verify that changing the selection updates the URL and the visible market data.
- [x] Make `Table` sorting controlled by the URL. Reuse `TableHeader`, `TableRow` and `ScrollArea`. Sort numeric values numerically and define the order of missing values.
- [x] Update `TradeTable` to use item IDs and nullable market fields. Reuse the existing quality colors and tooltips.
- [x] Show Units, Lowest, Market, Vendor, VS Market, Sold and Median for 7 and 30 days. Show Highest across servers in both views and Changed for a single server.
- [x] Connect Download CSV to the current filtered and sorted results.
- [x] Measure rendering and scrolling with the full GTN dataset before deciding on virtualization.

**Check** — Copy a filtered and sorted URL into a new tab. Verify the controls, row order and CSV. Test clearing filters and browser Back and Forward.

## 4. Open an SWTOR item modal at `/$id`

- [x] Replace local item selection in `TradeTable` with route navigation. Resolve the item by ID even if the current filters hide its row.
- [x] Extend `MarketDialog` inside the existing `Modal`. Reuse `DetailedTooltip`, `Tooltip`, `ScrollArea`, `MarketCharts` and `ChartPlot`.
- [x] Show the icon, name, quality, category, subcategory, type, grade, levels, rating, description and available source links.
- [x] Replace mock history with real server quotes and sales history. Connect server selection, date ranges, log scale and history CSV export.
- [x] Add the acquisition and profit sections from stages 5–7. Link ingredients and other related items to their own `/$id` routes.
- [x] Handle unknown IDs and missing sections. Test direct links, refresh, Escape, the close button, backdrop clicks and browser navigation.
- [x] Preserve the table's filters, sort order and scroll position when returning from the modal. Restore keyboard focus to the opener when available.

**Check** — Open a shared item URL directly, inspect its charts, follow an ingredient link and return to the original table view.

## 5. Connect crew skills and item acquisition

- [x] Load the 14 skill catalogs for the selected patch. Normalize recipes, ingredients, missions and reward data into the [crew models](src/models/crew.ts).
- [x] Index recipes by output item and ingredients by item ID. Support multiple recipes for one item, batch quantities and nested crafting. Detect cycles.
- [x] Show skill requirements, recipe sources, costs, durations, mission conditions and deprecated status.
- [x] Join mission rewards by mission ID and outcome. Preserve the published quantities, ranges and conditional percentages.
- [x] Use material descriptions, skill, grade and reward text to suggest possible mission drops. Label suggestions until confirmed.
- [x] Link gathering locations and other sources when the item identity is verified. Record missing quest, vendor, loot and gathering details.

**Check** — Trace Rubat Artifice Bonded Attachment through its three ingredients to the Sea Caves of Iskalon mission for Rubat Crystal.

## 6. Fill missing mission rewards

- [x] Open the reward editor from the item's acquisition details. Reuse the existing inputs, buttons and modal styling.
- [x] Prefill known Jedipedia values. Offer editing only for missing fields, including duration when absent.
- [x] Allow multiple runs per mission and multiple rewards per run. Capture quantities on normal successes only. Distinguish an explicit zero from an omitted item.
- [x] Validate quantities and allow corrections to personal observations. Store supplements separately by mission ID and patch.
- [x] Resolve each field from Jedipedia first. Use personal observations for gaps and show the sample size for estimated yields.
- [x] Reapply source precedence after refresh. Keep observations available for review when Jedipedia fills a gap.

**Check** — Record quantities of 2, 4 and 0 for one item. Verify the mean of 2, then omit a quantity and verify that it is excluded. Confirm that a newly published value takes priority.

## 7. Calculate profit for the selected item

- [x] Implement the [profit models](src/models/profit.ts) for bought ingredients and self-supply. Keep each estimate tied to the selected item, acquisition path, server and snapshot.
- [x] For purchased ingredients, calculate the cost of the required quantities and the final crafting time. Flag insufficient supply and the assumption that all units cost Lowest.
- [x] For self-supply, include the required gathering, mission and crafting steps. Account for batch sizes, intermediate ingredients and the selected time model.
- [x] For each mission reward, calculate a separate estimate using only that item's sale revenue and the full mission cost and duration. Never sum estimates across rewards.
- [x] Use published yields and personal observations according to stage 6. Use only normal success drops. Show which inputs prevent a calculation.
- [x] Use Market only and flag missing Market values. Show profit per batch, per unit and per hour. Explain the price, quantity, cost and time behind each result.
- [x] Add the four applicable profit columns to the GTN table and connect sorting to the URL. Show the acquisition breakdown in the item modal.

**Check** — Reproduce the [sample calculation](docs/gtn-models.md) of 2,808 credits in materials and a loss of 1,460 per unit at Market. Check a multi-output recipe, a loss, a missing price and a mission with several rewards.

## 8. Verify the complete flow

- [x] Compare the table, filters and item details with the live GTN page for the same server and snapshot.
- [x] Check keyboard navigation, focus, tooltips, scrollbars, long names and narrow screens in the existing SWTOR theme.
- [x] Verify the English UI, English game data and patch label.
- [x] Publish the Vite build to GitHub Pages. Test direct item links with filters and sorting, refresh and closing an item opened from an external link.
- [x] Run `npm run lint` and `npm run build`. Verify the production build with live data.

## Library decisions

The project already uses React, TypeScript, Vite and Tailwind CSS. Review dependencies at the stage where their benefit can be demonstrated.

| Library | When to consider it |
|---|---|
| `@tanstack/react-router` | Stage 3. Recommended candidate for typed search parameters, the item route and browser navigation under the GitHub Pages base path. |
| `@tanstack/react-query` | Stage 2. Consider if shared catalog requests, snapshot refresh and on-demand history need coordinated caching. |
| `@tanstack/react-table` | Stage 3. Start with the existing table and controlled sorting. Revisit if column and filter logic becomes difficult to maintain. |
| `@tanstack/react-virtual` | Stage 3. Used for continuous scrolling. Verify compatibility with the existing table and scrollbars. |
| `@tanstack/react-form` | Stage 6. Consider for repeatable reward rows and validation across runs. Keep the existing SWTOR controls. |

## Implementation choices

- [x] Show profits only after selecting one server.
- [x] Use sequential work by one companion before fees.
- [x] Store personal observations locally per patch and mission.
