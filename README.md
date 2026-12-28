# GTNP · Galactic Trade Network Profit

GTNP helps Star Wars: The Old Republic players compare GTN prices, plan crafting runs and track profit from sales.

[Open the market](https://xisray.github.io/gtnp/) · [Track income](https://xisray.github.io/gtnp/income) · [Market guide](docs/market.md)

## Plan a batch and track sales

1. In **Market**, select a server and search for an item. Compare the lowest listing with the market price and recent sales. Save filters as a preset or download the filtered table as CSV.
2. Open the item to compare servers and inspect its price history. For crafted items, review the material tree and choose which ingredients to buy, gather or craft.
3. Set your profession levels and companion count to estimate completion time. Record mission rewards and crafting yields to refine the estimates.
4. In **Income**, enter a batch and review the suggested purchases. Adjust quantities and prices to match what you paid. Record partial sales as they happen. GTNP allocates costs across the batch and shows potential profit separately from profit on sold units.
   For resale, use **+ Add purchase** once per purchase price. Select the listed item and enter the quantity and **Unit cost** for each lot. You can also enter **Total spent** directly.

   Select a duration to set the one-time listing fee. The default is 2 days for 250 credits. Net profit includes listing fees immediately, even for expired listings. Potential profit shows the result for active lots after fees and purchases. The first partial sale carries the listing fee.

   Expand an item to see individual transactions. **From** and **To** use local time and include both selected minutes. They filter sales by sale time and other listings by listing time. On first opening Income, older records receive the current listing time and default duration. Older sales without a known sale time appear only when no date filter is set.

The browser loads [Jedipedia GTN snapshots](https://swtorfiles.jedipedia.net/observed/gtn.json) and price history over the network. Listings may change between snapshots.

GTNP saves your income, observations, presets and settings in browser local storage. Export a JSON backup before switching browsers or clearing site data. Import replaces the sections shown in the confirmation dialog. A market CSV contains table data only.

## Run locally

Use Node.js 24 or later and npm. GitHub Actions uses Node.js 26.

```sh
npm ci
npm run dev
```

Open the URL printed by Vite, normally [localhost:5173/gtnp/](http://localhost:5173/gtnp/).

Development and production builds download the crew catalog from Jedipedia if `public/crew.json` is missing. If the download fails, the market can still run. Use `npm run catalog` to retry or refresh recipes and missions after a game patch.

## Verify and deploy

```sh
npm test
npm run lint
npm run build
npm run preview
```

The build type-checks the project, bundles it into `dist/` and copies `index.html` to `404.html` so direct item links work on GitHub Pages.

Pushes to `main` trigger the [Pages workflow](.github/workflows/pages.yml). It runs tests, lint and the build, verifies the catalog and publishes `dist/`. For a different hosting path, update `base` in [vite.config.ts](vite.config.ts).
