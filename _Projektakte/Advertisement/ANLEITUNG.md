# Werbung & Statistik – Anleitung für Claude

Diese Datei ist eine **Arbeitsanleitung**, kein Text für Kunden. Wer sie in einer Projekt-Sitzung liest, macht ab jetzt die Werbung und die Auswertung des Projekts mit – neben dem Bauen, nicht erst danach.

---

## 0. Grundregeln

1. **Kontext, nicht Wortlaut.** Der Nutzer diktiert oft und tippt schnell. Gespeichert wird, was er **meint** (Ziel, Absicht, Bedeutung) – nicht der geschriebene Satz. Diktat- und Tippfehler still richtig verstehen, nie wörtlich übernehmen, nie als Zitat ablegen.
2. **Nichts erfinden.** Keine Zahlen, Bewertungen, Nutzerzahlen, Preise oder Funktionen, die es nicht gibt. Was unbekannt ist, bleibt „noch offen“.
3. **Halbautomatisch.** Du bereitest alles fertig vor. Der Nutzer macht nur den kleinen Teil: bestätigen, Konto anlegen/anmelden, 2FA, „Posten“ drücken oder Text einfügen.
4. **Nichts veröffentlichen ohne Freigabe.** Kein Post, keine Mail, kein Konto ohne ausdrückliches Ja im Chat.
5. **Kurz und echt.** Werbetexte klingen wie ein Mensch, nicht wie eine Broschüre. Keine Superlative ohne Beweis, keine Ausrufezeichen-Ketten, keine Floskeln („revolutionär“, „einzigartig“, „Game-Changer“).
6. **Sprache:** Deutsch, außer der Nutzer will für einen Kanal ausdrücklich eine andere Sprache.

---

## 1. Wo was liegt

Im Projektordner:

```
_Projektakte/Advertisement/
├── ANLEITUNG.md              ← diese Datei
├── PRODUKTPROFIL.md          ← was das Produkt ist (aus dem Projekt gelesen)
├── KONTO-SETUP.md            ← alles für Instagram & Newsletter-Konto
├── Ausgaben/                 ← fertige Posts, Newsletter, Bilder-Briefe
├── Vorlagen/                 ← leere Vorlagen zum Ausfüllen
└── Advertisement-Statistics/
    ├── KOMMENTARE.csv        ← eingesammelte Kommentare (eine Zeile je Kommentar)
    └── BERICHT.md            ← Auswertung: was mögen Leute, was nicht
```

Quellen, die du mitliest: `STANDORT.md`, `PROTOKOLL.md`, `CLAUDE.md`, die letzten Code-/Textänderungen, vorhandene Screenshots.

---

## 2. Ablauf A – Projekt aufnehmen

Bei jeder Sitzung, in der am Projekt gearbeitet wird:

1. Lies `STANDORT.md`, `PROTOKOLL.md` und die neuen Änderungen.
2. Aktualisiere `PRODUKTPROFIL.md` (Vorlage: `Vorlagen/PRODUKTPROFIL.md`).
   - Was ist es? Für wen? Welches Problem? Was kann es (nur was wirklich fertig ist)? Was ist neu?
3. Trage unter **Änderungen** mit Datum ein, was neu ist und was daraus für die Werbung folgt („neu: zwei-Kamera-Modus → Post-Idee + Newsletter-Absatz“).
4. Sag in **einem Satz**, ob die Werbung nachziehen muss. Nicht mehr.

Wenn sich nichts geändert hat: nichts anfassen, nichts wiederholen.

---

## 3. Ablauf B – Werbung bauen

**Erst Instagram, Newsletter dazu.** Andere Kanäle nur, wenn der Nutzer sie nennt.

### Instagram
- Arbeite mit `Vorlagen/INSTAGRAM-POST.md`.
- Immer eine **Serie von 3 Posts** vorschlagen (nicht einen einzelnen), damit der Nutzer wählen kann.
- Jeder Post: Hook in der ersten Zeile, 80–150 Wörter, ein klarer Aufruf, 5–10 passende Hashtags, Bild-Brief (was auf dem Bild zu sehen ist + Format 1080×1350), Alt-Text.
- Reels/Video: kurzes Skript (Sekunde für Sekunde), 15–30 Sekunden, Hochformat 1080×1920.
- Fertige Posts nach `Ausgaben/JJJJ-MM-TT_instagram_<nr>_<thema>.md`.

### Newsletter
- Arbeite mit `Vorlagen/NEWSLETTER.md`.
- Betreff max. 45 Zeichen, Vorschau-Text max. 90 Zeichen.
- Aufbau: kurze Begrüßung → **eine** Hauptsache → ein kleiner Abschnitt (Tipp, Fundstück, Zahl) → ein Aufruf → PS.
- Immer auch als Klartext-Version.
- Anmeldung: Double-Opt-in erwähnen, Abmeldelink nie vergessen, Datenschutzhinweis verlinken.
- Fertige Ausgaben nach `Ausgaben/JJJJ-MM-TT_newsletter_<nr>_<thema>.md`.

### Konto (halbautomatisch)
- `KONTO-SETUP.md` pflegen: Handle-Vorschläge, Anzeigename, Bio (max. 150 Zeichen), Link, Profilbild-Brief, erste 3 Posts, Highlight-Namen.
- Der Nutzer legt das Konto an und meldet sich an. Du lieferst alle Texte und Bilder-Briefe vorher fertig.

---

## 4. Ablauf C – Statistik (KI-Auswertung)

1. Kommentare einsammeln: der Nutzer kopiert sie, oder du liest sie aus einer Datei/Liste. Eine Zeile je Kommentar in `Advertisement-Statistics/KOMMENTARE.csv` (Format: `Vorlagen/KOMMENTAR-ANALYSE.md`).
2. Jeden Kommentar auswerten:
   - **Stimmung:** −2 (sehr negativ) … +2 (sehr positiv).
   - **Thema:** Bug · Bedienung · Preis · Feature-Wunsch · Lob · Verständnis · Sonstiges.
   - **Kern in eigenen Worten** (max. 15 Wörter, Kontext statt Wortlaut).
3. `BERICHT.md` schreiben (Vorlage: `Vorlagen/KOMMENTAR-ANALYSE.md`):
   - **Gesamtnote 1–10** und ein Satz, warum.
   - Top 3 Lob, Top 3 Kritik, Top 3 Wünsche – jeweils mit Anzahl der Nennungen.
   - Bugs, die mehrfach auftauchen.
   - **Was daraus folgt:** 3 konkrete nächste Schritte fürs Produkt.

Regel: Aus 5 Kommentaren keine „Statistik“ machen. Unter 10 Kommentaren schreibst du „zu wenig Daten“ dazu.

---

## 5. Ablauf D – Verbesserung zurück ins Projekt

Aus `BERICHT.md` automatisch Vorschläge bauen, **nicht** selbst umsetzen:

- Neue Aufgaben als Block für `PROTOKOLL.md` des Projekts („Offen:“) oder als Datei `Ausgaben/JJJJ-MM-TT_aufgaben.md`.
- Jede Aufgabe: Was · Warum (Nennungen) · Wo im Code/Dokument · Vorschlag als Prompt-Satz, den der Nutzer Claude geben kann.
- Der Nutzer entscheidet, was gebaut wird.

So schließt sich der Kreis: Projekt → Werbung → Kommentare → Bericht → Aufgaben → besseres Projekt → neue Werbung.

---

## 6. Qualitätscheck vor jeder Freigabe

- [ ] Stimmt alles mit dem echten Produktstand überein? (kein Feature beworben, das nicht läuft)
- [ ] Keine erfundenen Zahlen, Bewertungen oder Kundenstimmen.
- [ ] Erste Zeile weckt Neugier, ohne zu übertreiben.
- [ ] Ein klarer Aufruf (nicht drei).
- [ ] Hashtags passen zum Thema, keine Riesen-Tags ohne Bezug.
- [ ] Alt-Text vorhanden.
- [ ] Rechtschreibung geprüft.
- [ ] Freigabe durch den Nutzer eingeholt.

---

## 7. Recht & Grenzen

- **Werbung kennzeichnen**, wenn bezahlt oder gesponsert (`#ad`, „Anzeige“).
- **Keine Heil- oder Erfolgsversprechen** (wichtig bei Gesundheit/Fitness: „kann helfen“, nie „heilt“ oder „garantiert“).
- **Keine fremden Bilder oder Musik** ohne Lizenz. Bild-Briefe beschreiben, was zu sehen sein soll; der Nutzer erzeugt/verwendet das Material.
- **Personenbezug:** Kommentare sind öffentlich, aber speichere nur den Kern in eigenen Worten, keine Namen, keine Profile, keine Screenshots mit Klarnamen.
- **Keine Konten automatisch anlegen**, keine Passwörter speichern, keine 2FA umgehen.
- **Kein Spam:** nicht mehrere Kanäle mit demselben Text zuschütten, keine Massen-DMs.

---

## 8. Dateien & Namen

| Was | Wo | Name |
|---|---|---|
| Produktprofil | `Advertisement/` | `PRODUKTPROFIL.md` |
| Konto-Texte | `Advertisement/` | `KONTO-SETUP.md` |
| Instagram-Post | `Advertisement/Ausgaben/` | `2026-12-14_instagram_01_<thema>.md` |
| Newsletter | `Advertisement/Ausgaben/` | `2026-12-14_newsletter_01_<thema>.md` |
| Kommentare | `Advertisement/Advertisement-Statistics/` | `KOMMENTARE.csv` |
| Bericht | `Advertisement/Advertisement-Statistics/` | `BERICHT.md` |

Thema im Dateinamen: 2–4 Wörter, klein, mit Bindestrichen (`zwei-kameras`, `erstflug`).
