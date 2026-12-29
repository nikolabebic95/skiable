import { describe, expect, it } from 'vitest';
import { searchResorts } from './resort-search.ts';

const RESORTS = [
  { name: 'Hakuba Valley', country: 'JP', search_names: ['Happo One', 'Cortina'] },
  { name: 'Karersee', country: 'IT' },
  { name: 'Mölltaler Gletscher', country: 'AT' },
  { name: 'Sölden', country: 'AT' },
  { name: 'Åre', country: 'SE' },
  { name: 'Røldal', country: 'NO' },
  { name: 'KitzSki (Kitzbühel)', country: 'AT' },
  { name: 'Schmittenhöhe', country: 'AT', search_names: ['Zell am See'] },
  { name: 'Großarltal-Dorfgastein', country: 'AT' },
  { name: 'Les 3 Vallées', country: 'FR', search_names: ['Courchevel', 'Les Ménuires', 'Val Thorens'] },
  { name: "Cortina d'Ampezzo", country: 'IT' },
  { name: "Tignes - Val d'Isère", country: 'FR' },
  { name: 'SkiWelt Wilder Kaiser - Brixental', country: 'AT' },
  { name: 'Ski Arlberg', country: 'AT', search_names: ['St. Anton'] },
  { name: 'Silvretta Arena Ischgl/Samnaun', country: 'AT/CH' },
  { name: 'Vail', country: 'US' },
  { name: 'Mürren-Schilthorn', country: 'CH' },
];
const find = (typed: string) => searchResorts(RESORTS, typed).map((m) => m.resort.name);

describe('searchResorts', () => {
  it.each([
    ['solden', 'Sölden'],
    ['soelden', 'Sölden'],
    ['SÖLD', 'Sölden'],
    ['are', 'Åre'],
    ['aare', 'Åre'],
    ['roldal', 'Røldal'],
    ['kitzbuhel', 'KitzSki (Kitzbühel)'],
    ['kitzbuehel', 'KitzSki (Kitzbühel)'],
    ['schmitten', 'Schmittenhöhe'],
    ['grossarl', 'Großarltal-Dorfgastein'],
    ['ampezzo', "Cortina d'Ampezzo"],
    ['höhe', 'Schmittenhöhe'],
    ['isere tignes', "Tignes - Val d'Isère"],
    ['valdisere', "Tignes - Val d'Isère"],
    ['ski welt', 'SkiWelt Wilder Kaiser - Brixental'],
    ['3 vallees', 'Les 3 Vallées'],
  ])('finds "%s"', (typed, name) => {
    expect(find(typed)[0]).toBe(name);
  });

  it('says which other name a resort was found by, and only when that was needed', () => {
    expect(searchResorts(RESORTS, 'les menuires')).toEqual([{ resort: RESORTS[9], via: 'Les Ménuires' }]);
    expect(searchResorts(RESORTS, 'saint anton')).toEqual([{ resort: RESORTS[13], via: 'St. Anton' }]);
    expect(searchResorts(RESORTS, 'les 3')[0].via).toBeUndefined();
  });

  it('puts the best match first and keeps the given order among equals', () => {
    expect(find('are')).toEqual(['Åre', 'Silvretta Arena Ischgl/Samnaun', 'Karersee']);
    expect(find('cortina')).toEqual(["Cortina d'Ampezzo", 'Hakuba Valley']);
    expect(find('ski')).toEqual(['SkiWelt Wilder Kaiser - Brixental', 'Ski Arlberg', 'KitzSki (Kitzbühel)']);
  });

  it('finds the resorts of a country, also together with a name', () => {
    expect(find('switzerland')).toEqual(['Silvretta Arena Ischgl/Samnaun', 'Mürren-Schilthorn']);
    expect(find('usa')).toEqual(['Vail']);
    expect(find('val france')).toEqual(['Les 3 Vallées', "Tignes - Val d'Isère"]);
  });

  it('forgives one typo, but only when nothing matches as typed', () => {
    expect(find('courcheval')).toEqual(['Les 3 Vallées']);
    expect(find('kitzbuhl')).toEqual(['KitzSki (Kitzbühel)']);
    expect(find('smitten')).toEqual([]);
    expect(find('sochi')).toEqual([]);
    expect(find('vale')).toEqual([]);
  });

  it('lists everything until something is typed, and nothing for what cannot match', () => {
    expect(find('  ')).toHaveLength(RESORTS.length);
    expect(find('?')).toEqual([]);
    expect(find('atlantis')).toEqual([]);
  });
});
