import { locateQuote } from "./checks";
import type { FactKey, Ticket } from "./ticket";

export type Segment = { text: string; facts: FactKey[] };

/** Découpe le message aux bords de chaque citation, pour surligner même celles qui se chevauchent. */
export function highlight(body: string, facts: Ticket["facts"]): Segment[] {
  const ranges = (Object.keys(facts) as FactKey[]).flatMap((key) => {
    const range = facts[key] && locateQuote(facts[key].quote, body);
    return range ? [{ key, start: range[0], end: range[1] }] : [];
  });
  const cuts = [
    ...new Set([0, body.length, ...ranges.flatMap(({ start, end }) => [start, end])]),
  ].sort((a, b) => a - b);

  return cuts.slice(0, -1).map((start, index) => {
    const end = cuts[index + 1];
    return {
      text: body.slice(start, end),
      facts: ranges.filter((range) => range.start <= start && range.end >= end).map(({ key }) => key),
    };
  });
}
