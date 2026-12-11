# Unser Hauskreis – auf Vercel online stellen

Du brauchst: ein kostenloses Vercel-Konto (vercel.com, Anmeldung z. B. mit GitHub) und Node.js auf deinem PC.

## 1. Projekt hochladen

Entpacke die ZIP-Datei, öffne im Ordner `hauskreis` ein Terminal und gib ein:

```
npx vercel
```

Beim ersten Mal meldest du dich an. Danach alle Fragen mit Enter bestätigen (Projektname z. B. `hauskreis`).

## 2. Datenbank anlegen

1. Auf vercel.com dein Projekt `hauskreis` öffnen
2. Reiter **Storage** → **Create Database** → **Upstash for Redis** (kostenloser Free-Plan)
3. Beim Verbinden das Projekt `hauskreis` auswählen und alle Umgebungen anhaken

Damit werden `KV_REST_API_URL` und `KV_REST_API_TOKEN` automatisch eingetragen.

## 3. Optional: Hauskreis-PIN

Wenn nicht jeder mit dem Link etwas eintragen soll:
**Settings** → **Environment Variables** → Name `HAUSKREIS_PIN`, Wert z. B. `1234`.
Jeder gibt den PIN einmal auf seinem Handy ein, danach nie wieder.
Ohne diese Variable funktioniert die Seite ganz ohne PIN.

## 4. Live schalten

```
npx vercel --prod
```

Die angezeigte Adresse (z. B. `https://hauskreis.vercel.app`) schickst du in die Hauskreis-Gruppe.
Tipp: Im Handy-Browser „Zum Startbildschirm hinzufügen“, dann ist es wie eine App.

## Später etwas ändern

`index.html` anpassen und wieder `npx vercel --prod` ausführen. Die Einträge bleiben erhalten.
