# Flightlog

Explore a Flighty CSV on a map, compare flight stats and export GPX tracks.
Your log stays in the browser. ADS-B lookup is optional.

With Node.js 22.12+ run `npm ci && npm run build`, then open `index.html`.
The build copies airline logos from Soaring Symbols and Simple Icons into
`dist/airlines/`. No server or online logo requests required.

Edit `src/` with `npm run dev` running. Reload the page after changes.
Run `npm test` to check your changes.

To enable Google sign-in, authorize your GitHub Pages origin in the
[Google web client](https://developers.google.com/identity/gsi/web/guides/get-google-api-clientid)
and set the repository Actions secret `GOOGLE_CLIENT_ID` to its client ID.

The bundled airport catalog uses airportsdata, OurAirports, OpenTravelData and GeoNames.
The [refresh script](scripts/airports.js) checks every airport code from its source files.
Create the GeoNames input with [the extractor](scripts/geonames-airports.py).
Edit localized labels in [airport-names.json](src/data/airport-names.json).
Catalog refreshes fill missing translations for matched airports.
For official coverage, supply current IATA and ICAO airport exports combined into
`official.csv` with columns `iata,icao,city,name,country,lon,lat,tz,elevation` (feet).
Pass it with `--official official.csv`.
Use official data only where your license permits.
