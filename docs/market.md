# GTNP market

Run npm ci with Node 24 or later. Run npm run catalog to refresh the English patch and crew snapshot, then npm run build and npm run preview. Development and production builds attempt a first download automatically when public/crew.json is missing. Run npm test and npm run lint before publishing.

The site root is https://xisray.github.io/gtnp/. GitHub Pages uses GitHub Actions as its source. On each push to main, .github/workflows/pages.yml runs tests, lint and the build, then publishes only dist. To retry a deployment, run the workflow manually on main. If the catalog download fails, the workflow reuses the published crew.json and checks it before deploying.

The build copies index.html to 404.html. GitHub Pages serves the fallback with HTTP 404 on an item path. The app reads the original path and query directly. Scripts, fonts and other assets use the /gtnp/ prefix.

## Shared links

Example [Star Forge attachment](https://xisray.github.io/gtnp/16141022405675369717?server=star-forge&q=Rubat&sort=lowest&dir=asc). Item, mission and recipe IDs are decimal strings. The table route has no ID. An unknown ID opens a dismissible message. Closing keeps the query even after direct entry.

| Parameter | Valid values and fallback |
| --- | --- |
| server | A loaded slug from gtn.json, otherwise all servers. If the summary failed, use the first available server. |
| category | Comma-separated category IDs or category.subcategory pairs from names-en. Ignore unknown values. Empty means all. |
| q | Case-insensitive substring in name, FQN or ID. Default empty. |
| sold | 1 requires positive seven-day volume. Otherwise off. |
| paths | Comma-separated itemID.activityID pairs. Default to the first active recipe, then the first active normal reward mission. |
| skills | Comma-separated profession slugs. The Crafting, Gathering and Mission skills groups select all professions in the group. Match any selected skill from the subcategory, acquisition or ingredient usage. |
| Numeric ranges | Append Min or Max to market (Price), units, sold7d, sold30d, buyUnit, buyBatch, buyHour, ownUnit, ownBatch or ownHour. Bounds are inclusive and profit can be negative. The six profit ranges require a single server. Legacy Lowest bounds are ignored. |
| sort | Ordered comma-separated keys. Common keys include name, category, profession, quality, level, grade, rating, units, lowest, highest, market, vendor, ratio, sold7d, median7d, sold30d (default), median30d. Single servers also support changedAt, lastSold, lastMedian, buyUnit, buyBatch, buyHour, ownUnit, ownBatch, ownHour. |
| dir | Comma-separated asc or desc (default), aligned with sort. Skip unknown and duplicate keys. Missing values sort last in both directions. |

Click a header for a single sort. Shift-click or enable Multi-sort to add keys and reverse directions. Earlier keys take precedence. Exact ties use the original item ID string. Use the priority controls to move a key earlier or remove it.

Highest is the maximum of server minima in both views. The single-server snapshot contains no local listing maximum.

The virtual table scrolls continuously with fixed headers and only renders the visible rows plus a small buffer. Legacy page parameters are ignored. The Columns menu controls visibility for the current browser. Item remains visible. CSV uses the same columns and includes the subcategory in Category. Hiding a column preserves sorting.

Unknown values display as — and export as empty cells. Zero remains zero. A sales-only row has no listing. A missing or zero Market cannot produce a percentage comparison. A zero Market still represents zero revenue. Changing the chart range or chart server is local to the dialog.

## Sources and estimates

GTN index, listings, aggregate, names, FQNs and history allow browser requests from Pages. History files use the last three ID digits. The crew page and AJAX materials, gathering and reward endpoints lack cross-origin permission. The catalog script resolves the patch, combines the 14 English catalogs, joins drops by mission and verifies gathering slugs against item links and names. It retains one example point per material and area. Refresh this catalog before each release.

The summary uses Jedipedia's aggregate. Profit requires one server and its snapshot. Only the selected product sells at Market. Divide the unit price by (1 + GTN tax rate) and round to the nearest credit before multiplying by quantity and subtracting costs. Rates are 6%, 8%, 10%, 12% and 14% up to and including 1M, 10M, 100M, 500M and 1B respectively, then 16%. All purchased inputs use Lowest if enough units exist. Self-supply uses whole batches in sequence on one companion. A missing source, gathering yield, cost or route duration is never assumed to be free or instantaneous. Quest, vendor purchase and loot catalogs are incomplete. Vendor is an NPC resale value.

Only normal success counts. Estimated units equal the conditional drop probability times the average valid positive quantity. Without observations, use the published minimum. At less than 100% chance this is a probability-weighted estimate, and a single run may yield zero. Personal runs in localStorage under gtnp:<patch> are grouped by mission ID. Explicit zero counts as a miss when a miss is possible. Blanks and quantities outside the published normal range are excluded. Published fields override observations. Each reward carries the entire mission cost and duration. Do not combine rewards. Personal observations stay in this browser and are excluded from shared URLs.

The sample attachment costs 2,808 credits. At Market 1,348 its loss is 1,460 per unit or 109,500 per hour. This calculation supersedes alternate sale prices and outcome scenarios in the original model notes.
