# Kommentare auswerten – Ablauf & Vorlage

## 1. Einsammeln

Eine Zeile je Kommentar in `KOMMENTARE.csv`:

```csv
datum;kanal;stimmmung;thema;kern;quelle
2026-12-14;instagram;-1;Bedienung;Video lädt langsam auf altem Handy;eigener Post
2026-12-14;instagram;2;Lob;endlich eine App die einem wirklich korrigiert;DM
```

- **datum:** JJJJ-MM-TT
- **kanal:** instagram · newsletter · app-store · youtube · reddit · sonstiges
- **stimmung:** −2 sehr negativ · −1 negativ · 0 neutral · 1 positiv · 2 sehr positiv
- **thema:** Bug · Bedienung · Preis · Feature-Wunsch · Lob · Verständnis · Sonstiges
- **kern:** was gemeint ist, in eigenen Worten, max. 15 Wörter, **keine Namen**
- **quelle:** woher (eigener Post, DM, Store-Bewertung …)

Semikolon als Trenner, weil Kommas in Kommentaren vorkommen.

## 2. Auswerten

Jede Zeile einmal durchgehen: Stimmung und Thema setzen, Kern formulieren. Bei unklaren Kommentaren „Sonstiges“ und Stimmung 0.

## 3. Bericht (`BERICHT.md`)

```markdown
# Auswertung – <Produkt> – Stand JJJJ-MM-TT

**Kommentare:** 42 (davon 31 mit klarer Meinung)

## Gesamtnote: 7/10
<Ein Satz, warum. z. B. „Gute Idee, aber die Einrichtung nervt.“>

## Verlauf
| Monat | Kommentare | Note |
|---|---|---|
| | | |

## Top 3 Lob
1. <Kern> – 12×
2. …

## Top 3 Kritik
1. <Kern> – 8×
2. …

## Top 3 Wünsche
1. <Kern> – 6×
2. …

## Bugs, die mehrfach auftauchen
| Bug | Nennungen | Wo |
|---|---|---|

## Was daraus folgt (3 nächste Schritte)
1. <Aufgabe> – warum: <Nennungen>
2. …
3. …

## Datenlage
<z. B. „38 Kommentare, also belastbar“ oder „nur 6 Kommentare – nur ein Hinweis, keine Statistik“>
```

## 4. Regeln

- Unter 10 Kommentaren: immer „zu wenig Daten“ dazuschreiben.
- Nie eine Note erfinden, wenn keine Kommentare da sind – dann „keine Daten“.
- Keine Namen, keine Profile, keine Screenshots mit Klarnamen.
- Zahlen aus dem Bericht nie in die Werbung übernehmen, ohne dass sie stimmen (z. B. „über 1.000 Nutzer“ nur, wenn es stimmt).
