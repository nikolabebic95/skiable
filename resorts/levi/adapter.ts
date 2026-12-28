import { panoraamaAdapter } from '../_shared/panoraama.ts';
import type { StatusAdapter } from '../../scripts/lib/types.ts';

// Source: the data file of the slope map on https://www.levi.fi/laskettelu-ja-hiihto/rinteet-ja-hissit/; see
// _shared/panoraama.ts. It doesn't say when the states were last saved.
//
// A slope is named by its number on the map ("7B.2", "ICE.1"), and only the parks have a name as well. The variable that
// holds the number at other resorts is just the row here.
//
// Left out: the connection routes, which never have a state, the skinning routes (uphill) and a second row of Sunny Express.
const NO_STATE_OR_UPHILL = /^(?:Siirtymäreitti|Skinnausreitti)/;
const SUNNY_EXPRESS_AGAIN = 31;

const SLOPE_NUMBER = /^(?:[A-Z]+|\d+B?)\.\d+(?= |$)/;
const ENTITIES: Record<string, string> = { '&auml;': 'ä', '&Auml;': 'Ä', '&ouml;': 'ö', '&Ouml;': 'Ö' };

const map = panoraamaAdapter('levi', [
  {
    base: 'levi_script',
    prefix: 'le',
    run: { number: '_rinne', name: '_nimi', fields: '' },
    lift: { number: '_hissi', name: '_hissin_nimi', fields: '_hissi' },
    skip: ({ kind, row, name }) => (kind === 'run' ? NO_STATE_OR_UPHILL.test(name) : row === SUNNY_EXPRESS_AGAIN),
  },
]);

const adapter = {
  parse: (raw) =>
    map
      .parse({ ...raw, levi_script: raw.levi_script?.replace(/&[aoAO]uml;/g, (e) => ENTITIES[e]) })
      .map(({ source_id: _row, ...item }) => {
        // Small lifts, which have no number, start with "= "
        if (item.kind === 'lift') return { ...item, source_name: item.source_name.replace(/^= /, '') };
        const number = SLOPE_NUMBER.exec(item.source_name)?.[0];
        return { ...item, ...(number ? { source_id: number } : {}), source_name: item.source_name.replace(/ non-groomed$/, '') };
      }),
} satisfies StatusAdapter;

export default adapter;
