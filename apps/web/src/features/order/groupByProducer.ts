import type { Wine } from '@vintner/contracts';

export type WineNameGroup = { name: string; wines: Wine[] };

export type ProducerGroup = {
  producer: string;
  names: WineNameGroup[];
};

const byText = (a: string, b: string) => a.localeCompare(b);

// Dated vintages newest first, non-vintage last, then smallest bottle first.
const byVintageThenSize = (a: Wine, b: Wine) =>
  (a.vintage === null ? 1 : 0) - (b.vintage === null ? 1 : 0) ||
  (b.vintage ?? 0) - (a.vintage ?? 0) ||
  a.sizeMl - b.sizeMl;

// Wine names are grouped by exact string equality.
export function groupByProducer(wines: Wine[]): ProducerGroup[] {
  return [...new Set(wines.map(({ producer }) => producer))]
    .sort(byText)
    .map((producer) => {
      const ofProducer = wines.filter((wine) => wine.producer === producer);
      const names = [...new Set(ofProducer.map(({ name }) => name))];
      return {
        producer,
        names: names.sort(byText).map((name) => ({
          name,
          wines: ofProducer
            .filter((wine) => wine.name === name)
            .sort(byVintageThenSize),
        })),
      };
    });
}
