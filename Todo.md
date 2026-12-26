# GTNP implementation checklist

Build the GTN browser first, then add item acquisition and profit estimates. Use the existing SWTOR components throughout. Each stage ends with a check that can be performed before moving on.

## Confirmed decisions

- [x] Host GTNP on GitHub Pages.
- [x] Offer All servers or one specific server in the market table.
- [x] Use Market as the default sale price for profit estimates.

## 1. Confirm the data and navigation contracts

- [ ] Review the [data models](docs/gtn-models.md) and [sample item](docs/gtn-example.json) against the GTN and Crew Skills pages.
- [ ] Check that the published GitHub Pages origin can fetch each Jedipedia endpoint from the browser. Identify any blocked requests before choosing a data delivery strategy.
- [ ] Define the URL query parameters for every filter and the active sort column and direction. Document defaults, allowed values and how to handle invalid links.
- [ ] Keep item, recipe and mission IDs as strings. Use the item ID for links and table row keys.
- [ ] Define how the UI displays missing values, zero values and unavailable calculations.

**Check** — A shared URL identifies the same market view and item on a fresh page load.

## 2. Load and normalize Jedipedia data

- [ ] Load the server index, snapshot timestamps, item names, categories and subcategories. Resolve the current patch for crew data and the header.
- [ ] Load server listings and sales-only records. Support the All servers summary and preserve each server's snapshot time.
- [ ] Map the source fields to [GTN models](src/models/gtn.ts). Keep prices per unit and distinguish a missing listing from zero sales.
- [ ] Resolve item icons and FQNs. Keep an item searchable by ID when its name or icon is missing.
- [ ] Load item history on demand using the ID suffix. Decode each period into time, low, high, median and sold units.
- [ ] Handle loading, empty results, partial data and failed requests. Prevent stale responses from replacing the current server or item.

**Check** — Compare a listed item, a sales-only item and an item with missing metadata against Jedipedia. Verify the same item on two servers.

## 3. Connect the GTN table to the URL

- [ ] Use `/` for the table and `/$id` for the same table with the item modal open. Keep the query string when opening or closing the modal.
- [ ] Match the Vite base and router base path to the GitHub Pages URL. For a project site, use the repository path so an item opens at `/<repo>/<id>`. See the [Vite deployment guide](https://vite.dev/guide/static-deploy.html#github-pages).
- [ ] Plan direct entry and refresh for item URLs. Evaluate a custom `404.html` fallback that loads the app at the requested path and preserves the query string. Check the HTTP status and asset paths on GitHub Pages. See [GitHub Pages custom 404 pages](https://docs.github.com/en/pages/getting-started-with-github-pages/creating-a-custom-404-page-for-your-github-pages-site).
- [ ] Replace the sample rows and hard-coded options in `App.tsx` with normalized data. Reuse `Header`, `Logo`, `LanguageSelector`, `Choice`, `Input`, `Checkbox`, `ClearButton` and `Button`.
- [ ] Connect server, category and subcategory, name/FQN/ID search, price bounds and recent sales filters to the URL. Match the available controls to the GTN page.
- [ ] Replace the duplicate server controls with one `Choice` for All servers or a single server. Verify that changing the selection updates the URL and the visible market data.
- [ ] Make `Table` sorting controlled by the URL. Reuse `TableHeader`, `TableRow` and `ScrollArea`. Sort numeric values numerically and define the order of missing values.
- [ ] Update `TradeTable` to use item IDs and nullable market fields. Reuse the existing quality colors and tooltips.
- [ ] Show Units, Lowest, Market, Vendor, VS Market, Sold and Median for 7 and 30 days. Show Highest in All servers and Changed in a single-server view.
- [ ] Connect Download CSV to the current filtered and sorted results.
- [ ] Measure rendering and scrolling with the full GTN dataset before deciding on virtualization.

**Check** — Copy a filtered and sorted URL into a new tab. Verify the controls, row order and CSV. Test clearing filters and browser Back and Forward.

## 4. Open an SWTOR item modal at `/$id`

- [ ] Replace local item selection in `TradeTable` with route navigation. Resolve the item by ID even if the current filters hide its row.
- [ ] Extend `MarketDialog` inside the existing `Modal`. Reuse `DetailedTooltip`, `Tooltip`, `ScrollArea`, `MarketCharts` and `ChartPlot`.
- [ ] Show the icon, name, quality, ID, FQN, category, subcategory, type, grade, levels, rating, description and available source links.
- [ ] Replace mock history with real server quotes and sales history. Connect server selection, date ranges, log scale and history CSV export.
- [ ] Add the acquisition and profit sections from stages 5–7. Link ingredients and other related items to their own `/$id` routes.
- [ ] Handle unknown IDs and missing sections. Test direct links, refresh, Escape, the close button, backdrop clicks and browser navigation.
- [ ] Preserve the table's filters, sort order and scroll position when returning from the modal. Restore keyboard focus to the opener when available.

**Check** — Open a shared item URL directly, inspect its charts, follow an ingredient link and return to the original table view.

## 5. Connect crew skills and item acquisition

- [ ] Load the 14 skill catalogs for the selected patch. Normalize recipes, ingredients, missions and reward data into the [crew models](src/models/crew.ts).
- [ ] Index recipes by output item and ingredients by item ID. Support multiple recipes for one item, batch quantities and nested crafting. Detect cycles.
- [ ] Show skill requirements, recipe sources, costs, durations, mission conditions and deprecated status.
- [ ] Join mission rewards by mission ID and outcome. Preserve the published quantities, ranges and conditional percentages.
- [ ] Use material descriptions, skill, grade and reward text to suggest possible mission drops. Label suggestions until confirmed.
- [ ] Link gathering locations and other sources when the item identity is verified. Record missing quest, vendor, loot and gathering details.

**Check** — Trace Rubat Artifice Bonded Attachment through its three ingredients to the Sea Caves of Iskalon mission for Rubat Crystal.

## 6. Fill missing mission rewards

- [ ] Open the reward editor from the item's acquisition details. Reuse the existing inputs, choices, buttons and modal styling.
- [ ] Prefill known Jedipedia values. Offer editing only for missing fields, including duration when absent.
- [ ] Allow multiple runs per mission and multiple rewards per run. Capture the outcome and each observed quantity. Distinguish an explicit zero from an omitted item.
- [ ] Validate quantities and allow corrections to personal observations. Store supplements separately by mission ID and patch.
- [ ] Resolve each field from Jedipedia first. Use personal observations for gaps and show the sample size for estimated yields.
- [ ] Reapply source precedence after refresh. Keep observations available for review when Jedipedia fills a gap.

**Check** — Record quantities of 2, 4 and 0 for one item. Verify the mean of 2, then omit a quantity and verify that it is excluded. Confirm that a newly published value takes priority.

## 7. Calculate profit for the selected item

- [ ] Implement the [profit models](src/models/profit.ts) for bought ingredients and self-supply. Keep each estimate tied to the selected item, acquisition path, server and snapshot.
- [ ] For purchased ingredients, calculate the cost of the required quantities and the final crafting time. Flag insufficient supply and the assumption that all units cost Lowest.
- [ ] For self-supply, include the required gathering, mission and crafting steps. Account for batch sizes, intermediate ingredients and the selected time model.
- [ ] For each mission reward, calculate a separate estimate using only that item's sale revenue and the full mission cost and duration. Never sum estimates across rewards.
- [ ] Use published yields and personal observations according to stage 6. Account for failure and critical success once. Show which inputs prevent a calculation.
- [ ] Use Market as the default sale price. Flag a missing Market value and apply the agreed fee rules. Show profit per batch, per unit and per hour. Explain the price, quantity, cost and time behind each result.
- [ ] Add the four applicable profit columns to the GTN table and connect sorting to the URL. Show the acquisition breakdown in the item modal.

**Check** — Reproduce the [sample calculation](docs/gtn-models.md) of 2,808 credits in materials and 6,192 credits per unit before fees at Lowest. Check a multi-output recipe, a loss, a missing price and a mission with several rewards.

## 8. Verify the complete flow

- [ ] Compare the table, filters and item details with the live GTN page for the same server and snapshot.
- [ ] Check keyboard navigation, focus, tooltips, scrollbars, long names and narrow screens in the existing SWTOR theme.
- [ ] Verify language switching, missing translations and the patch label against the agreed language coverage.
- [ ] Publish the Vite build to GitHub Pages. Test direct item links with filters and sorting, refresh and closing an item opened from an external link.
- [ ] Run `npm run lint` and `npm run build`. Verify the production build with live data.

## Library decisions

The project already uses React, TypeScript, Vite and Tailwind CSS. Review dependencies at the stage where their benefit can be demonstrated.

| Library | When to consider it |
|---|---|
| `@tanstack/react-router` | Stage 3. Recommended candidate for typed search parameters, the item route and browser navigation under the GitHub Pages base path. |
| `@tanstack/react-query` | Stage 2. Consider if shared catalog requests, snapshot refresh and on-demand history need coordinated caching. |
| `@tanstack/react-table` | Stage 3. Start with the existing table and controlled sorting. Revisit if column and filter logic becomes difficult to maintain. |
| `@tanstack/react-virtual` | Stage 3. Use if measurements show slow rendering or scrolling. Verify compatibility with the existing table and scrollbars. |
| `@tanstack/react-form` | Stage 6. Consider for repeatable reward rows and validation across runs. Keep the existing SWTOR controls. |

## Open decisions

- [ ] Profit sale price — should users be able to switch from Market to another price basis?
- [ ] Profit in All servers mode — choose how to report estimates across servers. Keep each acquisition and sale on the same server unless cross-server trading is explicitly requested.
- [ ] Fees and time — confirm the fee rules and whether hourly profit uses sequential work by one companion or parallel work.
- [ ] Personal observations — local storage or a synchronized account.
- [ ] Language coverage — confirm whether RU applies to the interface, game data or both. The current selector offers EN and RU.
