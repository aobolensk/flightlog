# python3 scripts/geonames-airports.py alternateNamesV2.zip allCountries.zip > geonames.csv
import csv
import re
import sys
from collections import defaultdict
from io import TextIOWrapper
from zipfile import ZipFile


def lines(archive, member):
    with ZipFile(archive) as source, source.open(member) as data:
        yield from TextIOWrapper(data, encoding="utf-8")


codes = defaultdict(list)
translations = defaultdict(list)
patterns = {"iata": r"[A-Z]{3}", "icao": r"[A-Z]{4}"}
for line in lines(sys.argv[1], "alternateNamesV2.txt"):
    fields = line.rstrip("\r\n").split("\t")
    if len(fields) < 4:
        continue
    _, place_id, scheme, code = fields[:4]
    if scheme in patterns and re.fullmatch(patterns[scheme], code):
        codes[place_id].append(code)
    if scheme in {"de", "ru", "zh", "zh-CN", "zh-Hans"} and code and not re.search(r"[=|]", code):
        preferred, _, colloquial, historic = fields[4:8]
        if not colloquial and not historic:
            flag = "p" if preferred else ""
            translations[place_id].append(f"{scheme}|{code}|{flag}")

writer = csv.writer(sys.stdout, lineterminator="\n")
writer.writerow([
    "codes", "name", "asciiname", "country", "lon", "lat", "tz",
    "elevation", "kind", "alt_name_section",
])
airports = []
for line in lines(sys.argv[2], "allCountries.txt"):
    place_id, details = line.split("\t", 1)
    if place_id not in codes and place_id not in translations:
        continue
    fields = details.rstrip("\r\n").split("\t")
    name, asciiname, _, lat, lon, feature_class, feature, country = fields[:8]
    names = "=".join(translations.get(place_id, []))
    if names and (feature_class == "P" or feature == "ISL"):
        writer.writerow(["", name, asciiname, country, lon, lat, "", "", "city", names])
    if feature not in {"AIRB", "AIRF", "AIRH", "AIRP", "AIRQ", "AIRS"}:
        continue
    elevation, zone = fields[14], fields[16]
    feet = round(int(elevation) / 0.3048) if elevation else ""
    inactive = feature == "AIRQ" or "(historical)" in name.lower()
    airports.append(
        (inactive, [
            " ".join(sorted(set(codes.get(place_id, [])))), name, asciiname, country,
            lon, lat, zone, feet, "airport", names,
        ])
    )
for _, record in sorted(airports, key=lambda airport: airport[0]):
    writer.writerow(record)
