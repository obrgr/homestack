# 🧺 Waschmaschine: Start- und Fertigmeldung

[waschmaschine.js](waschmaschine.js) erkennt Waschgänge anhand der elektrischen Leistung. Zum Start verschickt es eine Meldung, zum Ende zusätzlich die ermittelte Laufzeit und den Energieverbrauch.

## Ablauf

1. Die Leistung wird alle **10 Sekunden** geprüft.
2. Mindestens **70 W für 120 Sekunden** markieren den Start eines Waschgangs.
3. Anschließend markieren weniger als **40 W für 180 Sekunden** das Programmende.
4. Steigt die Leistung während der jeweiligen Erkennungsphase wieder über bzw. fällt unter die Grenze, beginnt diese Phase bei erneut erfüllter Bedingung von vorn.

Als Beginn und Ende der Laufzeit werden die Anfänge der bestätigten Start- und Ruhephase verwendet. Der Energiezähler wird dagegen erst bei bestätigtem Start und Ende gelesen. Der Verbrauch ist daher eine Näherung für den Waschgang.

## Voraussetzungen & Einrichtung

- ioBroker mit JavaScript-Adapter.
- Ein Leistungsmesser mit aktueller Leistung in **Watt** und kumuliertem Energiezähler in **Wh**; hier ein Shelly Plug.
- Ein globaler Benachrichtigungsdienst mit `Notify.once(key, cooldownMinutes, level, title, message)`. Dessen Implementierung ist hier nicht enthalten.

[waschmaschine.js](waschmaschine.js) in ein neues ioBroker-JavaScript-Skript kopieren, `POWER_ID` und `ENERGY_ID` anpassen und aktivieren. Liefert der Energiezähler kWh, muss die Umrechnung im Skript angepasst werden.

## Einstellungen

| Konstante | Standard | Bedeutung |
| --- | --- | --- |
| `START_POWER_W` | `70` | Startschwelle, einschließlich Grenzwert |
| `START_TIME_SEC` | `120` | Dauer oberhalb der Startschwelle |
| `FINISH_POWER_W` | `40` | Leistung muss zum Ende unter dieser Grenze liegen |
| `FINISH_TIME_SEC` | `180` | Dauer unterhalb der Endschwelle |
| `CHECK_INTERVAL_SEC` | `10` | Abtastintervall |
| `NOTIFY_COOLDOWN_MIN` | `60` | Sperrzeit für den externen Notify-Service, getrennt für Start und Ende |

## Hinweise zum Betrieb

Die Schwellen sollten zum Leistungsprofil der eigenen Maschine passen: Längere Programmpausen unter 40 W können sonst als Ende erkannt werden. Fehlende oder ungültige Leistungswerte werden übersprungen. Ist der Energiezähler ungültig oder seine Differenz negativ, erscheint der Verbrauch als „unbekannt“.

Der laufende Waschgang wird nur im Arbeitsspeicher gespeichert. Ein Skriptneustart setzt die Erkennung zurück.
