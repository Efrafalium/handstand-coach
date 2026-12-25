# Protokoll – Handstand Coach

## 2026-12-13 – In die Projekt-Werkstatt umgezogen
Gemacht: Projekt nach /Users/Projects-All/handstand-coach verschoben und wieder mit GitHub verbunden (Efrafalium/handstand-coach, main). Stand = letzter Commit dcc411d (Zwei-Kamera-Modus), nichts abweichend.
Offen: Zwei-Kamera-Modus mit iPhone + iPad echt testen; Analyse mit echten Videos kalibrieren; App alle 7 Tage neu installieren (kostenloser Apple-Account).
Dateien: PROTOKOLL.md (nur lokal, nicht im Repo)

## 2026-12-13 – In die Projekt-Werkstatt eingeordnet
Gemacht: Ordner in die Werkstatt einsortiert, Struktur ergänzt.
Offen: STANDORT.md ausfüllen, Ziel unter "Über dieses Projekt" in CLAUDE.md festhalten.
Dateien: CLAUDE.md, PROTOKOLL.md, STANDORT.md, Starter

## 2026-12-14 – Werbe-Paket übernommen und Testlauf
Gemacht: Regel-Paket aus dem Projekt `Tools & KI/Advertisment tool - Statistics` nach `_Projektakte/Advertisement/` kopiert und den Werbe-Block in `CLAUDE.md` ergänzt. Erster Testlauf: `PRODUKTPROFIL.md` aus README/STANDORT gefüllt, `KONTO-SETUP.md` (Handle, Bio, Profilbild-Brief, erste 3 Posts, Newsletter-Anbieter), 3 Instagram-Posts und 1 Newsletter-Ausgabe geschrieben. Zwei-Kamera-Modus bewusst nicht beworben (noch nicht echt getestet).
Offen: Screenshots für die Werbung fehlen; Bilder nur als Brief, noch nicht erzeugt; Instagram-Konto + Newsletter-Anbieter anlegen; Freigabe der Texte.
Dateien: `_Projektakte/Advertisement/{ANLEITUNG,LIESMICH,SNIPPET-CLAUDE,PRODUKTPROFIL,KONTO-SETUP}.md`, `_Projektakte/Advertisement/Vorlagen/*`, `_Projektakte/Advertisement/Ausgaben/2026-12-14_*`, `CLAUDE.md`

## 2026-12-14 – Werbung angelegt (allgemeines Werkzeug)
Gemacht: Werbe-Ordner im Projekt über das allgemeine Werkzeug angelegt; `PRODUKTPROFIL.md`, `KONTO-SETUP.md`, drei Instagram-Posts und die erste Newsletter-Ausgabe in `Ausgaben/` erstellt. `CLAUDE.md` verweist auf die zentrale Anleitung (`Tools & KI/Advertisment tool - Statistics/_Projektakte/Advertisement/ANLEITUNG.md`). Nur getestete Funktionen beworben; Zwei-Kamera-Modus nicht erwähnt. Freigabe fehlt noch.
Offen: Bilder aus den Bild-Briefen erzeugen oder vom Nutzer bereitstellen; Instagram-Konto/Newsletter-Anbieter anlegen; Texte freigeben und posten.
Dateien: `_Projektakte/Advertisement/PRODUKTPROFIL.md`, `KONTO-SETUP.md`, `Ausgaben/2026-12-14_*`, `Advertisement-Statistics/KOMMENTARE.csv`, `CLAUDE.md`

## 2026-12-18 – Erster echter Werbe-Lauf (Phase 1: Tester gesucht)
Gemacht: Echte Screenshots aus dem Demo-Modus aufgenommen (5 Bilder, 1080 × 1350, in `_Projektakte/Advertisement/Ausgaben/bilder/`). Texte auf Phase 1 umgestellt: Die Analyse wird ehrlich als unkalibrierter Prototyp beworben, mit dem Ziel, Tester zu finden. Drei neue Instagram-Posts und Newsletter 01 „Tester gesucht“ geschrieben, ein Aufruf pro Post. PRODUKTPROFIL und KONTO-SETUP aktualisiert (Bio für die Beta, Absendername offen gelassen). Die Entwürfe vom 14.12. liegen in `Ausgaben/ersetzt/`. Anlass: die Business-Analyse im Busniesfinder (Handstand Coach als Projekt Nr. 1).
Offen: Freigabe der Texte; Instagram-Konto und Newsletter-Anbieter anlegen (Nutzer); Impressum und Datenschutz für Web-App und Newsletter; Kalibrierung mit 20–30 echten Videos; Kommentare danach in KOMMENTARE.csv.
Dateien: `_Projektakte/Advertisement/{PRODUKTPROFIL,KONTO-SETUP}.md`, `_Projektakte/Advertisement/Ausgaben/2026-12-18_*`, `Ausgaben/bilder/*`, `Ausgaben/ersetzt/*`

## 2026-12-18 – Werbung freigegeben
Gemacht: Der Nutzer hat die drei Instagram-Posts und Newsletter 01 im Chat freigegeben. Die Freigabe ist in den Dateien abgehakt, das Produktprofil ist aktualisiert.
Offen: Instagram-Konto anlegen und die Posts veröffentlichen (Nutzer). Newsletter erst verschicken, wenn Impressum und Datenschutz stehen.
Dateien: `_Projektakte/Advertisement/PRODUKTPROFIL.md`, `Ausgaben/2026-12-18_*`

## 2026-12-22 – Direktlink zu einer Lektion (?lesson=)
Gemacht: Der Coach öffnet mit `?lesson=<id>` direkt die passende Lektion, genau wie ein Tipp auf die Karte. Es gehen die Coach-ids (`kickup`, `press` …) und die ids aus dem Akro-Katalog (`hs.kick-up` …). Danach verschwindet der Parameter aus der Adresse, ein Neuladen startet normal. Unbekannte ids starten ganz normal. So landet „Mit Kamera prüfen“ aus OpenGym+ in der richtigen Lektion.
Geprüft: `npm test` 47 grün (neu: tests/deeplink.test.mjs); im Browser kickup, hs.press, unbekannte id und ohne Parameter getestet, keine Konsolenfehler (Subagent).
Offen: Der Direktlink öffnet auch noch gesperrte Lektionen (bewusst, man kommt gezielt aus OpenGym+). „Als Training eintragen“ zurück nach OpenGym+ fehlt noch.
Dateien: `_Projektakte/Software/deeplink.js` (neu), `app.js`, `tests/deeplink.test.mjs` (neu)

## 2026-12-23 – Mehr Übungen für Linie & Balance, Figuren-Erkennung, Sprach-Coach
Gemacht (Subagenten): 16 neue Lektionen aus dem Akro-Katalog und den Handstand-Quellen, nur Linie und Balance (keine Rollen): Linie (facedown, pikeTaps, wallface, wallTaps, wallShift), Balance (floatingToes), Figuren an der Wand und frei (Päckchen, Diamant, Straddle, Stag, gestreckt) und ein Formen-Flow. Neues Feld `shape` und `test.shapeSec` pro Lektion; Onboarding-Start per id. Neu `shapes.js` (erkennt die Figur aus Knie-/Hüftwinkel und Beinabstand) und `coach.js` (Sprachbefehle: „Langsamer, ruhiger“ bei hektischer Bewegung, Form-Ansage „Päckchen – halten“, Korrekturen, am Ende „Gut! Noch eine Runde“ oder „Pause, dann ruhiger“; höchstens ein Hinweis alle 3 s). Texte in `i18n/coach.js` (de, en). Formname wird live unten links angezeigt.
Geprüft: `npm test` 60 grün; im Browser neue Lektionen, Direktlinks und Demo-Modus ohne Konsolenfehler (Subagent).
Offen: Schwellen nur an künstlichen Posen getestet, mit echten Videos kalibrieren. In reiner Seitenansicht sind Straddle und Diamant schwer zu sehen (Frontkamera noch nicht genutzt). Neue Lektionen nur Deutsch/Englisch übersetzt. Formabschnitte noch nicht auf dem Ergebnis-Bildschirm. Rollen kommen später.
Dateien: _Projektakte/Software/{lessons.js,shapes.js,coach.js,i18n/coach.js,i18n/de.js,ui/record.js,tests/*}

## 2026-12-23 – Übungskatalog wie OpenHandstand, mit Skizzen
Gemacht (Subagenten): Der Nutzer wollte die Skizzen auch hier und denselben Katalog wie OpenHandstand. Neues `scripts/sync-catalog.mjs` (`npm run sync-catalog`) holt aus dem Akro-Katalog genau die 105 Handstand-Übungen, die OpenHandstand zeigt (approved, Lernschritte und Übungen, ohne reine Kamera-Übungen), nach `catalog.js` und die Skizzen nach `sketches/`. Neuer Bildschirm „Übungen · 105“ (Karte auf dem Lektionen-Tab) nach Bereichen Balance, Ausdauer, Eingänge, Figuren, Linie, Press, Aufwärmen, mit Skizze je Zeile; Detailseite mit großer Skizze, Texten, Dosis und Knopf zur passenden Lektion. Skizzen auch in der Lektion und in der laufenden Trainingsübung. 16 neue Texte in allen 8 Sprachen. Lange Test-Kriterien stehen nur auf der Detailseite (lief auf dem Handy über den Rand).
Geprüft: `npm test` 64/64; im Browser (Subagent) DE und EN, Desktop und Handy: alle 105 Bilder laden, Details, Lektions-Knopf, Training mit Skizze, keine Konsolenfehler.
Offen: Die 72 neuen Übungen haben nur Deutsch und Englisch (andere Sprachen zeigen Englisch). Zurück-Knopf der Lektion heißt „Lektionen“, auch wenn man aus dem Katalog kommt. Nach Ja des Nutzers ins öffentliche Repo gepusht.
Dateien: _Projektakte/Software/{scripts/sync-catalog.mjs,catalog.js,library.js,ui/library.js,sketches/,app.js,ui/home.js,ui/training.js,index.html,package.json,i18n/*.js,tests/library.test.mjs}, _Projektakte/Advertisement/PRODUKTPROFIL.md

## 2026-12-23 – Werbung: Kunden-Perspektiven und Post 04 in drei Varianten
Gemacht: Testlauf des Werbe-Werkzeugs. `PERSPEKTIVEN.md` angelegt (`wand-einsteiger`, `calisthenics`, `yoga`, alle Annahme mit Beleg aus dem Profil). `PRODUKTPROFIL.md` nachgezogen: 16 neue Lektionen; Figuren-Erkennung und Sprach-Coach als „nicht bewerben“ (nur künstliche Posen getestet). Post 04 „Übungskatalog“ in drei Varianten (`post-04-<perspektive>`) mit zwei echten Screenshots aus der App (Katalog-Liste, Skizze Floating Toes). Posts 01–03 zählen als Perspektive `alle`. `KOMMENTARE.csv` auf neues Format, `REICHWEITE.csv` neu.
Offen: Freigabe von Post 04; Instagram-Konto; nach dem Posten Zahlen je Post-ID in `REICHWEITE.csv`.
Dateien: `_Projektakte/Advertisement/{PERSPEKTIVEN,PRODUKTPROFIL}.md`, `Ausgaben/2026-12-23_instagram_04_uebungskatalog.md`, `Ausgaben/bilder/2026-12-23_0{6,7}_*.jpg`, `Advertisement-Statistics/{KOMMENTARE,REICHWEITE}.csv`

## 2026-12-23 – Video-Ad „So funktioniert's“ in vier Fassungen + Erklärbild
Gemacht: Echte App im Demo-Modus automatisch aufgenommen (`Ausgaben/video/05-so-funktionierts/aufnahme.cjs`), daraus mit dem Video-Baukasten des Werbe-Werkzeugs vier 25-s-Reels (alle, `wand-einsteiger`, `calisthenics`, `yoga`) und ein Erklärbild „Filmen. Fehler sehen. Gezielt üben.“ gerendert. Texte in `Ausgaben/2026-12-23_reel_05_so-funktionierts.md`. Zwei-Kamera-Karte nicht im Video.
Offen: Freigabe; danach Zahlen je `reel-05-<perspektive>` in `REICHWEITE.csv`.
Dateien: `_Projektakte/Advertisement/Ausgaben/video/05-so-funktionierts/*`, `Ausgaben/2026-12-23_reel_05_so-funktionierts.md`

## 2026-12-25 – Drehplan für Video 06 „Echt + App“
Gemacht: `Ausgaben/video/06-echt-und-app/DREHPLAN.md` mit 6 Einstellungen (E1–E6) und 2 Bildschirmaufnahmen (S1/S2): Handlung, Kamera, Bildaufbau, Technik, Ehrlichkeit (echte Analyse desselben Versuchs, kein Demo-Skelett zu echter Person), Einwilligung. Drehbuch `drehbuch-alle.json` und Vorschau `vorschau-06-alle.mp4` mit Platzhaltern an den Stellen der Clips.
Offen: Clips filmen und in `clips/` legen, dann rendern; Fassungen je Perspektive.
Dateien: `_Projektakte/Advertisement/Ausgaben/video/06-echt-und-app/*`
