# Red December · HIV/AIDS in São Paulo State

A dashboard with two side-by-side maps (Azure Maps with a swipe curtain), a spiral streamgraph of diagnoses per month, and HIV care-cascade indicators (late diagnosis, ART start, viral suppression) by territory: Municipality, DRS, RRAS and Health Region, with filters for sex, age group, race/colour and schooling. The interface is in Portuguese.

**Live demo:** [https://edneimendes.com.br/hiv/](https://edneimendes.com.br/hiv/)

**Stack:** plain HTML, CSS and JavaScript, no build step. Azure Maps Web SDK.

## Quick start

```bash
python3 -m http.server 8000   # the indicator panel works without the map
```

For the map, run it with the API through the [Static Web Apps CLI](https://learn.microsoft.com/azure/static-web-apps/static-web-apps-cli-overview) and an `api/local.settings.json`:

```json
{
  "IsEncrypted": false,
  "Values": {
    "FUNCTIONS_WORKER_RUNTIME": "node",
    "AzureWebJobsStorage": "",
    "AZURE_MAPS_KEY": "<Azure Maps primary key>"
  }
}
```

```bash
npx @azure/static-web-apps-cli start . --api-location api
```

Keys never live in the code: the API reads environment variables. Locally, use `api/local.settings.json` (already in `.gitignore`); on Azure Static Web Apps, set them under *Environment variables*.

## Project layout

| Path | What it does |
| --- | --- |
| `dv_dados.js` | DOM-free data engine (aggregated cubes, filters, layers by division and year) |
| `dv_graficos.js` | SVG charts |
| `dv_app.js` | Maps, panel and interaction |
| `data/hiv_dados.json` | Aggregated data; `data/geo_*.geojson` are the division meshes |

## Sources

All data comes from public downloads by Brazil's Ministry of Health (Department of HIV/AIDS, Tuberculosis, Viral Hepatitis and STIs, Dathi: PIMC, PrEP, PEP, HIV care cascade and PQAVS panels, and Sinan AIDS tables), plus SEADE population estimates. The repository holds only aggregated counts; the municipality is the place of care.

Where to download the data (public panels):

- [HIV panel](https://www.gov.br/saude/pt-br/composicao/svsa/cnie/painel-hiv), Ministry of Health, SVSA/CNIE
- [CNIE panels](https://www.gov.br/saude/pt-br/composicao/svsa/cnie), General Coordination of Epidemiological Information and Analysis
- [HIV/AIDS information materials](https://www.gov.br/aids/pt-br/assuntos/hiv-aids/materiais-informativos), Dathi summaries and bulletins

## Contributing

Issues and pull requests are welcome. Read [CONTRIBUTING.md](CONTRIBUTING.md) first; every change reaches `master` through a pull request reviewed by the maintainer. Please follow the [Code of Conduct](CODE_OF_CONDUCT.md) and report vulnerabilities as described in [SECURITY.md](SECURITY.md).

More detail lives in the [wiki](https://github.com/edneismendes/painel-hiv-dezembro-vermelho/wiki).

## License

[MIT](LICENSE) © Ednei Mendes · [edneimendes.com.br](https://edneimendes.com.br)
