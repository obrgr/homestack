# 📊 Telegram-Tagesübersicht

[TelegramStatus.1.js](TelegramStatus.1.js) sendet täglich um **21:00 Uhr** eine Übersicht zu Wetter und Wassertank an einen Telegram-Chat.

## Inhalt der Nachricht

- Aktuelle Außentemperatur sowie Tagesminimum und Tagesmaximum.
- Tankfüllstand in Prozent mit einem Balken aus zehn Segmenten und Tankinhalt in Litern.
- Differenz zum Tankstand der gestrigen Tagesübersicht, wenn ein gültiger Vergleichswert vorhanden ist.
- Hinweise auf Sensorwerte, deren letzte Aktualisierung mindestens **60 Minuten** zurückliegt.
- Datum und Uhrzeit der Übersicht.

Die Tankdifferenz beschreibt die Änderung des Füllstands zwischen zwei Übersichten, einschließlich Entnahme und Zufluss. Sie ist kein separater Verbrauchszähler.

## Voraussetzungen & Einrichtung

1. ioBroker-JavaScript-Adapter und einen eingerichteten Telegram-Adapter mit Zugriff auf den Zielchat bereitstellen.
2. Datenpunkte für Außentemperatur in °C, Tankfüllstand in Prozent und Tankinhalt in Litern bereitstellen.
3. [TelegramStatus.1.js](TelegramStatus.1.js) als neues JavaScript-Skript anlegen.
4. `TELEGRAM_INSTANCE` (hier `telegram.1`), `GROUP_CHAT_ID` und die drei Sensor-IDs anpassen.
5. Skript aktivieren. Zum einmaligen Versandtest kann der auskommentierte Aufruf `//sendDailyStatus();` vorübergehend aktiviert werden; danach wieder auskommentieren.

Ein Testversand speichert ebenfalls den aktuellen Tankstand als Tagesvergleichswert. Die Versandzeit wird mit `schedule('0 21 * * *', ...)` festgelegt; die Zeitzone der ioBroker-Laufzeit muss dazu passen.

## Konfiguration

| Konstante | Bedeutung |
| --- | --- |
| `TELEGRAM_INSTANCE` | Telegram-Adapterinstanz |
| `GROUP_CHAT_ID` | Zielchat oder Zielgruppe |
| `ID_TEMPERATUR` | Außentemperatur |
| `ID_WASSERTANK_PROZENT` | Tankfüllstand in Prozent |
| `ID_WASSERTANK_LITER` | Tankinhalt in Litern |
| `SENSOR_STALE_AFTER_MINUTES` | Alter für Sensorhinweise, standardmäßig `60` Minuten |

## Gespeicherte Statistik

Das Skript erstellt diese Datenpunkte selbst unter `0_userdata.0.telegram.tagesstatistik`:

| Datenpunkt | Inhalt |
| --- | --- |
| `min_temp` / `max_temp` | Tagesminimum und Tagesmaximum in °C |
| `date` | Datum der aktuellen Temperaturstatistik |
| `daily_volume` | Tankstand der zuletzt versendeten Übersicht in Litern |
| `daily_volume_date` | Datum dieses Tankstands |

Temperaturänderungen aktualisieren Minimum und Maximum; Werte außerhalb von −50 bis 60 °C werden dabei verworfen. Um **00:00 Uhr** wird die Tagesstatistik mit dem aktuellen Temperaturwert neu begonnen. Ein während eines Stillstands verpasster Tageswechsel wird beim Start, beim nächsten Temperaturereignis oder beim Erstellen der Übersicht nachgeholt. Messwerte aus der Ausfallzeit werden nicht rekonstruiert.

Ein Vortagesvergleich wird nur angezeigt, wenn der gespeicherte Tankstand exakt von gestern stammt. Sensoralter wird anhand von `state.ts` geprüft, also anhand der letzten Aktualisierung. Beim Start wird keine Übersicht automatisch verschickt; verpasste Versandtermine werden nicht nachgeholt.
