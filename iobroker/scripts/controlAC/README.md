# ❄️ Remko-Klimaautomatik

[controlAC.js](controlAC.js) steuert eine Remko-Klimaanlage über MQTT. Innen- und Außentemperatur sowie zwei Fensterkontakte bestimmen, wann gekühlt werden darf.

## Schaltregeln

| Aktion | Bedingung |
| --- | --- |
| Kühlbedarf aktivieren | Innentemperatur **über 27 °C** |
| Einschalten erlauben | Kühlbedarf aktiv, außen **mindestens 26,5 °C**, beide Fenster geschlossen und Schließverzögerung abgelaufen |
| Ausschalten | Innen **unter 26,5 °C** oder außen **unter 26,5 °C** |
| Wegen Fenster ausschalten | Fensterstatus seit **60 Sekunden** nicht vollständig geschlossen |
| Nach Fensterschließung freigeben | Beide Fenster seit **60 Sekunden** geschlossen |

Zwischen 26,5 und 27 °C bleibt der bisherige Kühlbedarf erhalten. Beim Skriptstart wird in diesem Bereich der aktuelle Power-Status als Ausgangspunkt verwendet. Ausschalten hat Vorrang vor Einschalten.

Beim Einschalten setzt das Skript die Solltemperatur auf **28 °C**, aktiviert Swing und schaltet die Anlage ein. Anschließend wird ein Resend ausgelöst; auch beim Ausschalten folgt ein Resend. Schaltsequenzen werden nacheinander ausgeführt und die Einschaltbedingungen unmittelbar vor dem Einschalten erneut geprüft.

## Voraussetzungen & Einrichtung

1. JavaScript-Adapter sowie Temperatur- und Fensterdatenpunkte bereitstellen; hier werden Homematic-Sensoren verwendet.
2. Eine funktionierende MQTT-Anbindung der Klimaanlage mit Datenpunkten für Power, Solltemperatur, Swing und Resend einrichten. Die Geräteanbindung selbst ist nicht Teil dieses Verzeichnisses.
3. [controlAC.js](controlAC.js) als JavaScript-Skript in ioBroker anlegen.
4. Die Konstanten `INDOOR_TEMPERATURE`, `OUTDOOR_TEMPERATURE`, `WINDOW_1`, `WINDOW_2` und alle `REMKO_*`-IDs anpassen.
5. Grenzwerte prüfen, Skript aktivieren und Schaltsequenzen im ioBroker-Log kontrollieren.

Fensterkontakte müssen echte Boolean-Werte liefern: `true` = offen, `false` = geschlossen. Der Power-Status akzeptiert Boolean-Werte und die Strings `'true'` / `'false'`. MQTT-Schreibwerte werden anhand des ioBroker-Objekttyps konvertiert; Resend wird ausdrücklich als String geschrieben.

## Einstellungen

| Konstante | Standard | Bedeutung |
| --- | --- | --- |
| `START_THRESHOLD` | `27` | Innentemperatur zum Aktivieren des Kühlbedarfs in °C |
| `STOP_THRESHOLD` | `26.5` | Innentemperatur zum Beenden des Kühlbedarfs in °C |
| `OUTDOOR_STOP_THRESHOLD` | `26.5` | Außentemperaturgrenze in °C |
| `TARGET_TEMPERATURE` | `28` | An die Klimaanlage gesendete Solltemperatur in °C |
| `WINDOW_OPEN_DELAY` | `60` | Ausschaltverzögerung bei offenem oder unbekanntem Fensterstatus in Sekunden |
| `WINDOW_CLOSE_DELAY` | `60` | Einschaltverzögerung nach vollständiger Fensterschließung in Sekunden |

## Verhalten bei fehlenden Werten

Unbekannte Fensterzustände verhindern das Einschalten und werden für die Ausschaltverzögerung wie offene Fenster behandelt. Bei ungültigen Temperaturen oder unbekanntem Power-Status führt die zentrale Prüfung keine Schaltung aus; das gilt auch für das Ausschalten.

Die erste Fensterprüfung erfolgt etwa zwei Sekunden nach dem Start. Auch bei bereits geschlossenen Fenstern beginnt dann zunächst die Schließverzögerung. Manuelle Änderungen des Power-Datenpunkts allein lösen keine Prüfung aus; das Skript reagiert auf Temperatur- und Fensteränderungen sowie seine Timer.
