`data/hiv_dados.json` holds `meta` (years, sources, notes), `geo` and `nomes` (municipalities and their divisions), `dims` (labels for sex, age group, race/colour and schooling), `pop` (population) and integer cubes stored column by column:

- `prim`: first records of people living with HIV, by municipality (`m`), year (`a`) and a combined profile key (`k`): counts, CD4 bands and time to ART.
- `ano`: people in care per year: on ART, viral load tested and suppressed.
- `mes`: diagnoses per month (`ym`), used by the spiral streamgraph.

State-level tables (`cascata`, `pqavs`, `prep`, `pep`, `sinan`) feed the panel cards. `dv_dados.js` turns the cubes into typed arrays and answers every query (layers, series, indicators) with memoisation; it has no DOM dependency. Municipality index 645 is "no municipality" (small municipalities grouped by the Ministry).