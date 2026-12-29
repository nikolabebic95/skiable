import { lumiplayAdapter } from '../_shared/lumiplay.ts';

export default lumiplayAdapter({
  // The Eyssina snow park and boardercross, which OpenStreetMap has as one area.
  alsoRuns: [
    'LIGNE VERTE FREESTYLE EYSSINA',
    'LIGNE BLEUE FREESTYLE EYSSINA',
    'LIGNE ROUGE FREESTYLE EYSSINA',
    'LIGNE NOIRE FREESTYLE EYSSINA',
    'BIG AIR EYSSINA',
    'LIGNE SLOPE STYLE EYSSINA',
    "BOARDERCROSS DE L'EYSSINA",
  ],
});
