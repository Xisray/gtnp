import { useState } from "react";
import { Button } from "./components/Button";
import { Checkbox } from "./components/Checkbox";
import { Choice } from "./components/Choice";
import { Input } from "./components/Input";
import { Header } from "./components/Header";
import { LanguageSelector, type Language } from "./components/LanguageSelector";
import { TradeTable, type TradeItem } from "./components/TradeTable";

const items: TradeItem[] = [
  {
    name: "Premium Data Spike",
    quality: "premium",
    category: "Crafting Material",
    units: 616977,
    lowest: 50,
    highest: 80000,
    market: 123,
    vendor: 36,
    ratio: -59,
    sold7d: 1708487,
    median7d: 119,
    sold30d: 4321102,
    median30d: 119,
  },
  {
    name: "Prototype Data Spike",
    quality: "prototype",
    category: "Crafting Material",
    units: 232479,
    lowest: 664,
    highest: 30000,
    market: 1042,
    vendor: 45,
    ratio: -36,
    sold7d: 954464,
    median7d: 880,
    sold30d: 2765987,
    median30d: 788,
  },
  {
    name: "Premium Lustrous Artifact Fragment",
    quality: "premium",
    category: "Crafting Material",
    units: 453496,
    lowest: 431,
    highest: 2300,
    market: 850,
    vendor: 55,
    ratio: -49,
    sold7d: 841648,
    median7d: 500,
    sold30d: 2002096,
    median30d: 665,
  },
  {
    name: "Premium Virulent Extract",
    quality: "premium",
    category: "Crafting Material",
    units: 484220,
    lowest: 190,
    highest: 2000,
    market: 637,
    vendor: 55,
    ratio: -70,
    sold7d: 903746,
    median7d: 722,
    sold30d: 1871731,
    median30d: 722,
  },
  {
    name: "Premium Unknown Microorganism",
    quality: "premium",
    category: "Crafting Material",
    units: 560335,
    lowest: 200,
    highest: 2200,
    market: 654,
    vendor: 55,
    ratio: -69,
    sold7d: 802492,
    median7d: 390,
    sold30d: 1854886,
    median30d: 638,
  },
  {
    name: "Premium Unknown Microorganism",
    quality: "premium",
    category: "Crafting Material",
    units: 560335,
    lowest: 200,
    highest: 2200,
    market: 654,
    vendor: 55,
    ratio: -69,
    sold7d: 802492,
    median7d: 390,
    sold30d: 1854886,
    median30d: 638,
  },
  {
    name: "Premium Unknown Microorganism",
    quality: "premium",
    category: "Crafting Material",
    units: 560335,
    lowest: 200,
    highest: 2200,
    market: 654,
    vendor: 55,
    ratio: -69,
    sold7d: 802492,
    median7d: 390,
    sold30d: 1854886,
    median30d: 638,
  },
  {
    name: "Premium Unknown Microorganism",
    quality: "premium",
    category: "Crafting Material",
    units: 560335,
    lowest: 200,
    highest: 2200,
    market: 654,
    vendor: 55,
    ratio: -69,
    sold7d: 802492,
    median7d: 390,
    sold30d: 1854886,
    median30d: 638,
  },
  {
    name: "Premium Unknown Microorganism",
    quality: "premium",
    category: "Crafting Material",
    units: 560335,
    lowest: 200,
    highest: 2200,
    market: 654,
    vendor: 55,
    ratio: -69,
    sold7d: 802492,
    median7d: 390,
    sold30d: 1854886,
    median30d: 638,
  },
  {
    name: "Premium Unknown Microorganism",
    quality: "premium",
    category: "Crafting Material",
    units: 560335,
    lowest: 200,
    highest: 2200,
    market: 654,
    vendor: 55,
    ratio: -69,
    sold7d: 802492,
    median7d: 390,
    sold30d: 1854886,
    median30d: 638,
  },
  {
    name: "Premium Unknown Microorganism",
    quality: "premium",
    category: "Crafting Material",
    units: 560335,
    lowest: 200,
    highest: 2200,
    market: 654,
    vendor: 55,
    ratio: -69,
    sold7d: 802492,
    median7d: 390,
    sold30d: 1854886,
    median30d: 638,
  },
  {
    name: "Premium Unknown Microorganism",
    quality: "premium",
    category: "Crafting Material",
    units: 560335,
    lowest: 200,
    highest: 2200,
    market: 654,
    vendor: 55,
    ratio: -69,
    sold7d: 802492,
    median7d: 390,
    sold30d: 1854886,
    median30d: 638,
  },
  {
    name: "Premium Unknown Microorganism",
    quality: "premium",
    category: "Crafting Material",
    units: 560335,
    lowest: 200,
    highest: 2200,
    market: 654,
    vendor: 55,
    ratio: -69,
    sold7d: 802492,
    median7d: 390,
    sold30d: 1854886,
    median30d: 638,
  },
  {
    name: "Premium Unknown Microorganism",
    quality: "premium",
    category: "Crafting Material",
    units: 560335,
    lowest: 200,
    highest: 2200,
    market: 654,
    vendor: 55,
    ratio: -69,
    sold7d: 802492,
    median7d: 390,
    sold30d: 1854886,
    median30d: 638,
  },
  {
    name: "Premium Unknown Microorganism",
    quality: "premium",
    category: "Crafting Material",
    units: 560335,
    lowest: 200,
    highest: 2200,
    market: 654,
    vendor: 55,
    ratio: -69,
    sold7d: 802492,
    median7d: 390,
    sold30d: 1854886,
    median30d: 638,
  },
  {
    name: "Premium Unknown Microorganism",
    quality: "premium",
    category: "Crafting Material",
    units: 560335,
    lowest: 200,
    highest: 2200,
    market: 654,
    vendor: 55,
    ratio: -69,
    sold7d: 802492,
    median7d: 390,
    sold30d: 1854886,
    median30d: 638,
  },
  {
    name: "Premium Unknown Microorganism",
    quality: "premium",
    category: "Crafting Material",
    units: 560335,
    lowest: 200,
    highest: 2200,
    market: 654,
    vendor: 55,
    ratio: -69,
    sold7d: 802492,
    median7d: 390,
    sold30d: 1854886,
    median30d: 638,
  },
  {
    name: "Premium Unknown Microorganism",
    quality: "premium",
    category: "Crafting Material",
    units: 560335,
    lowest: 200,
    highest: 2200,
    market: 654,
    vendor: 55,
    ratio: -69,
    sold7d: 802492,
    median7d: 390,
    sold30d: 1854886,
    median30d: 638,
  },
  {
    name: "Premium Unknown Microorganism",
    quality: "premium",
    category: "Crafting Material",
    units: 560335,
    lowest: 200,
    highest: 2200,
    market: 654,
    vendor: 55,
    ratio: -69,
    sold7d: 802492,
    median7d: 390,
    sold30d: 1854886,
    median30d: 638,
  },
    {
    name: 'Premium Unknown Microorganism', quality: 'premium', category: 'Crafting Material',
    units: 560335, lowest: 200, highest: 2200, market: 654, vendor: 55, ratio: -69,
    sold7d: 802492, median7d: 390, sold30d: 1854886, median30d: 638,
  },
    {
    name: 'Premium Unknown Microorganism', quality: 'premium', category: 'Crafting Material',
    units: 560335, lowest: 200, highest: 2200, market: 654, vendor: 55, ratio: -69,
    sold7d: 802492, median7d: 390, sold30d: 1854886, median30d: 638,
  },
    {
    name: 'Premium Unknown Microorganism', quality: 'premium', category: 'Crafting Material',
    units: 560335, lowest: 200, highest: 2200, market: 654, vendor: 55, ratio: -69,
    sold7d: 802492, median7d: 390, sold30d: 1854886, median30d: 638,
  },
    {
    name: 'Premium Unknown Microorganism', quality: 'premium', category: 'Crafting Material',
    units: 560335, lowest: 200, highest: 2200, market: 654, vendor: 55, ratio: -69,
    sold7d: 802492, median7d: 390, sold30d: 1854886, median30d: 638,
  },
    {
    name: 'Premium Unknown Microorganism', quality: 'premium', category: 'Crafting Material',
    units: 560335, lowest: 200, highest: 2200, market: 654, vendor: 55, ratio: -69,
    sold7d: 802492, median7d: 390, sold30d: 1854886, median30d: 638,
  },
    {
    name: 'Premium Unknown Microorganism', quality: 'premium', category: 'Crafting Material',
    units: 560335, lowest: 200, highest: 2200, market: 654, vendor: 55, ratio: -69,
    sold7d: 802492, median7d: 390, sold30d: 1854886, median30d: 638,
  },
    {
    name: 'Premium Unknown Microorganism', quality: 'premium', category: 'Crafting Material',
    units: 560335, lowest: 200, highest: 2200, market: 654, vendor: 55, ratio: -69,
    sold7d: 802492, median7d: 390, sold30d: 1854886, median30d: 638,
  },
    {
    name: 'Premium Unknown Microorganism', quality: 'premium', category: 'Crafting Material',
    units: 560335, lowest: 200, highest: 2200, market: 654, vendor: 55, ratio: -69,
    sold7d: 802492, median7d: 390, sold30d: 1854886, median30d: 638,
  },
    {
    name: 'Premium Unknown Microorganism', quality: 'premium', category: 'Crafting Material',
    units: 560335, lowest: 200, highest: 2200, market: 654, vendor: 55, ratio: -69,
    sold7d: 802492, median7d: 390, sold30d: 1854886, median30d: 638,
  },
    {
    name: 'Premium Unknown Microorganism', quality: 'premium', category: 'Crafting Material',
    units: 560335, lowest: 200, highest: 2200, market: 654, vendor: 55, ratio: -69,
    sold7d: 802492, median7d: 390, sold30d: 1854886, median30d: 638,
  },
    {
    name: 'Premium Unknown Microorganism', quality: 'premium', category: 'Crafting Material',
    units: 560335, lowest: 200, highest: 2200, market: 654, vendor: 55, ratio: -69,
    sold7d: 802492, median7d: 390, sold30d: 1854886, median30d: 638,
  },
    {
    name: 'Premium Unknown Microorganism', quality: 'premium', category: 'Crafting Material',
    units: 560335, lowest: 200, highest: 2200, market: 654, vendor: 55, ratio: -69,
    sold7d: 802492, median7d: 390, sold30d: 1854886, median30d: 638,
  },
    {
    name: 'Premium Unknown Microorganism', quality: 'premium', category: 'Crafting Material',
    units: 560335, lowest: 200, highest: 2200, market: 654, vendor: 55, ratio: -69,
    sold7d: 802492, median7d: 390, sold30d: 1854886, median30d: 638,
  },
    {
    name: 'Premium Unknown Microorganism', quality: 'premium', category: 'Crafting Material',
    units: 560335, lowest: 200, highest: 2200, market: 654, vendor: 55, ratio: -69,
    sold7d: 802492, median7d: 390, sold30d: 1854886, median30d: 638,
  },
    {
    name: 'Premium Unknown Microorganism', quality: 'premium', category: 'Crafting Material',
    units: 560335, lowest: 200, highest: 2200, market: 654, vendor: 55, ratio: -69,
    sold7d: 802492, median7d: 390, sold30d: 1854886, median30d: 638,
  },

];

const servers = [
  { value: "darth-malgus", label: "Darth Malgus" },
  { value: "satele-shan", label: "Satele Shan" },
  { value: "shae-vizla", label: "Shae Vizla" },
  { value: "star-forge", label: "Star Forge" },
  { value: "the-leviathan", label: "The Leviathan" },
  { value: "tulak-hord", label: "Tulak Hord" },
  { value: "tulak-hord1", label: "Tulak Hord" },
  { value: "tulak-hord2", label: "Tulak Hord" },
  { value: "tulak-hord3", label: "Tulak Hord" },
  { value: "tulak-hord4", label: "Tulak Hord" },
  { value: "tulak-hord5", label: "Tulak Hord" },
  { value: "tulak-hord6", label: "Tulak Hord" },
  { value: "tulak-hord7", label: "Tulak Hord" },
];

const categories = [
  {
    value: "crafting",
    label: "Crafting Material",
    subitems: [
      { value: "slicing", label: "Slicing" },
      { value: "archaeology", label: "Archaeology" },
      { value: "bioanalysis", label: "Bioanalysis" },
    ],
  },
  {
    value: "weapons",
    label: "Weapons",
    subitems: [
      { value: "lightsabers", label: "Lightsabers" },
      { value: "blasters", label: "Blasters" },
    ],
  },
  { value: "mounts", label: "Mounts" },
];

function App() {
  const [language, setLanguage] = useState<Language>("EN");
  const [server, setServer] = useState<string | null>(null);
  const [selectedServers, setSelectedServers] = useState<string[]>([]);
  const [category, setCategory] = useState<string | null>(null);
  const [selectedCategories, setSelectedCategories] = useState<string[]>([]);
  const [filter, setFilter] = useState("");
  const [price, setPrice] = useState("100");
  const [sold, setSold] = useState(false);

  return (
    <>
      <Header
        left={
          <h1 className="text-[clamp(0.875rem,2.4vw,1.7rem)] leading-tight uppercase text-[#d9f4ff]">
            Galactic Trade Network <span className="text-[#70e4bd]">Profit</span>
          </h1>
        }
        right={
          <>
            <span className="text-sm whitespace-nowrap text-[#93b5cd]">
              Patch <strong className="text-[#d3efff]">8.0.0c</strong>
            </span>
            <LanguageSelector value={language} onChange={setLanguage} />
          </>
        }
      />
      <main className="flex flex-wrap items-end gap-4 p-8">
        <Choice
          label="Server"
          placeholder="All servers"
          options={servers}
          value={server}
          onChange={setServer}
          className="w-56"
        />
        <Choice
          multichoice
          label="Servers"
          placeholder="All servers"
          options={servers}
          value={selectedServers}
          onChange={setSelectedServers}
          className="w-64"
        />
        <Choice
          label="Category"
          placeholder="All categories"
          options={categories}
          value={category}
          onChange={setCategory}
          className="w-64"
        />
        <Choice
          multichoice
          label="Categories"
          placeholder="All categories"
          options={categories}
          value={selectedCategories}
          onChange={setSelectedCategories}
          className="w-64"
        />
        <Input
          label="Filter"
          placeholder="Name, FQN or id"
          clearable
          value={filter}
          onChange={setFilter}
          className="w-64"
        />
        <Input
          label="Price"
          type="number"
          clearable
          min={0}
          placeholder="min"
          value={price}
          onChange={setPrice}
          className="w-36"
        />
        <Checkbox
          label="Sold in the last 7 days"
          checked={sold}
          onChange={setSold}
        />
        <Button>Download CSV</Button>
        <TradeTable items={items} />
      </main>
    </>
  );
}

export default App;
