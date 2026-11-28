# US Car Library (static site)

A fast, static, browsable view of the US car library (1950 to now): search, filter by make / year range / vehicle class / confidence, and drill down make → model → year timeline → trims, engines, drivetrain, specs and source citations.

Owned by Cache Brands LLC.

## Layout
- `public/` – the site (plain HTML/CSS/JS, no build step). This is what gets published.
- `public/data/index.json` – makes plus a compact model/year index used for search and filters (~57 KB gzipped).
- `public/data/makes/<slug>.json` – full detail for one make, lazy-loaded when you open it.
- `public/data/car_library.csv` – full CSV download.
- `tools/export_data.py` – regenerates `public/data/` from `car_library.sqlite`.
- `render.yaml` – Render Blueprint for a free static site.

## Refresh the data
    python3 tools/export_data.py /path/to/car_library.sqlite
    cp /path/to/car_library.csv public/data/car_library.csv

## Run locally
    python3 -m http.server 8000 -d public

Data comes only from public sources (EPA fueleconomy.gov, NHTSA vPIC, Wikipedia, Classic Car Database). Every row cites its sources; a blank field means no source supported a value.
