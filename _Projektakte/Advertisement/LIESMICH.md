# Werbung & Statistik – so benutzt du das Paket

Ein **Regel-Paket** für Claude. Keine App. Du gibst es einem Projekt mit, und Claude macht dort die Werbung und die Auswertung mit – statt jedes Mal alles neu zu erfinden.

## In ein Projekt übernehmen

Einmal pro Projekt:

```bash
PK="/Users/Projects-All/Tools & KI/Advertisment tool - Statistics/_Projektakte/Advertisement"
cp -Rn "$PK" "<Projektordner>/_Projektakte/"
```

Dann in der `CLAUDE.md` des Projekts den Block aus `SNIPPET-CLAUDE.md` anhängen. Fertig.

## Im Projekt starten

In der Sitzung einfach sagen:

> „Lies `_Projektakte/Advertisement/ANLEITUNG.md` und mach die Werbung für dieses Projekt.“

Oder Schritt für Schritt:

| Du sagst | Claude macht |
|---|---|
| „Nimm das Projekt auf“ | liest Projekt, füllt `PRODUKTPROFIL.md` |
| „Mach 3 Instagram-Posts“ | schreibt 3 Posts in `Ausgaben/` |
| „Schreib die erste Newsletter-Ausgabe“ | schreibt Ausgabe in `Ausgaben/` |
| „Richte das Konto ein“ | füllt `KONTO-SETUP.md`, du legst an |
| „Wer sind wir online?“ | füllt Bio, Profilbild-Brief, erste Posts |
| „Werte die Kommentare aus“ | schreibt Kommentare in die CSV, dann `BERICHT.md` |
| „Was soll ich als Nächstes bauen?“ | 3 Aufgaben aus `BERICHT.md`, als Prompt-Sätze |

## Was drin ist

```
Advertisement/
├── ANLEITUNG.md          ← die Regeln (das Herz)
├── LIESMICH.md           ← diese Datei
├── SNIPPET-CLAUDE.md     ← Block für die CLAUDE.md eines Projekts
├── PRODUKTPROFIL.md      ← entsteht beim ersten Lauf
├── KONTO-SETUP.md        ← entsteht beim ersten Lauf
├── Ausgaben/             ← fertige Posts, Newsletter
├── Vorlagen/             ← leere Vorlagen
└── Advertisement-Statistics/
    ├── KOMMENTARE.csv    ← gesammelte Kommentare
    └── BERICHT.md        ← Auswertung
```

## Drei Regeln, die immer gelten

1. **Kontext statt Wortlaut** – gemerkt wird, was gemeint ist, nicht der diktierte Satz.
2. **Halbautomatisch** – Claude bereitet vor, du machst den letzten kleinen Schritt.
3. **Nichts ohne Freigabe** – kein Post, keine Mail, kein Konto von allein.

## Dieses Projekt (das Original)

Hier wird das Paket gepflegt. Verbesserungen an `ANLEITUNG.md` und den Vorlagen passieren hier, danach in die Projekte kopieren (der `cp`-Befehl oben überschreibt nichts, was schon da ist; für Updates `cp -R` ohne `-n` benutzen, aber vorher prüfen).
