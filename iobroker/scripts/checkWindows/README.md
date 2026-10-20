# 🪟 Fensterempfehlung bei Sommerhitze

[checkWindows.js](checkWindows.js) vergleicht die Außentemperatur mit der Temperatur einzelner Räume und empfiehlt per Benachrichtigung, Fenster zu öffnen oder zu schließen. Es steuert keine Fensterantriebe.

## So funktioniert es

- **Schließen:** Das Fenster ist offen und draußen ist es mindestens **0,3 °C wärmer** als im Raum.
- **Öffnen:** Das Fenster ist geschlossen und draußen ist es mindestens **0,3 °C kühler** als im Raum.
- Beide Empfehlungen gelten nur ab **25 °C Außentemperatur**.
- Eine Empfehlung muss **20 Minuten** bestehen bleiben. Vor dem Versand wird sie erneut geprüft; entfällt die Bedingung zwischenzeitlich, wird der Timer abgebrochen.

Das Skript prüft beim Start sowie bei Änderungen der Temperaturen oder Fensterkontakte. Nachrichten enthalten Raumname, Außen- und Innentemperatur.

## Voraussetzungen & Einrichtung

1. JavaScript-Adapter sowie Datenpunkte für Außentemperatur, Raumtemperaturen und Fensterkontakte bereitstellen; hier werden Homematic-Datenpunkte verwendet.
2. Einen globalen `Notify`-Service mit folgender Schnittstelle bereitstellen:
   ```javascript
   Notify.once(key, cooldownMinutes, level, title, message);
   ```
   Die Implementierung dieses Dienstes ist in diesem Verzeichnis nicht enthalten.
3. [checkWindows.js](checkWindows.js) als JavaScript-Skript in ioBroker anlegen.
4. `OUTSIDE_TEMP` und die Einträge in `rooms` anpassen. Jeder Raum benötigt einen eindeutigen Namen sowie `temp` und `window` als Datenpunkt-IDs.
5. Skript aktivieren und die Meldungen mit dem Präfix `[Fenster]` im Log prüfen.

Die Fensterkontakte müssen im Skript als `true` für offen und `false` für geschlossen vorliegen.

## Einstellungen

| Konstante | Standard | Bedeutung |
| --- | --- | --- |
| `CHECK_AFTER_MINUTES` | `20` | Wartezeit bis zur erneuten Prüfung und Benachrichtigung |
| `MIN_DELTA` | `0.3` | Mindestunterschied zwischen Außen- und Innentemperatur in °C |
| `NOTIFY_COOLDOWN_MIN` | `60` | An `Notify.once` übergebene Sperrzeit je Raum und Aktion |
| `MIN_OUTSIDE_TEMP_FOR_NOTIFY` | `25` | Untere Außentemperaturgrenze in °C für beide Empfehlungen |

Nach einem Versand beginnt eine weitere Wartezeit erst bei einem neuen relevanten Datenpunkt-Ereignis. Die Sperrzeit verwaltet der externe `Notify`-Service. Timer liegen nur im Arbeitsspeicher und beginnen nach einem Skriptneustart neu.
