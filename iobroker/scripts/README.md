# 🏠 ioBroker-Skripte

JavaScript-Automationen für Temperatur, Fenster, Haushaltsgeräte und Energie im Homestack.

| Skript | Aufgabe |
| --- | --- |
| [🪟 Fensterempfehlung](checkWindows/README.md) | Öffnen oder Schließen anhand der Innen- und Außentemperatur empfehlen |
| [❄️ Klimaautomatik](controlAC/README.md) | Remko-Klimaanlage abhängig von Temperatur und Fensterstatus steuern |
| [🧺 Waschmaschine](waschmaschine/README.md) | Start und Ende per Leistungsmessung erkennen und melden |
| [📊 Telegram-Tagesübersicht](TelegramBot/README.md) | Wetter und Wassertank jeden Abend zusammenfassen |
| [⚡ PowerStream-Manager](powerstream-manager/readme.md) | EcoFlow-Ausgangsleistung anhand des Netzbezugs regeln |
| [🎄 Weihnachtsbeleuchtung](weihnachtsbeleuchtung/weihnachtsbeleuchtung.js) | Shelly bei Sonnenuntergang einschalten, alle vier Stunden kurz neu starten und um 01:00 Uhr ausschalten |

## Einrichtung

1. Im ioBroker-JavaScript-Adapter ein neues Skript vom Typ **JavaScript** anlegen.
2. Den Inhalt der jeweiligen `.js`-Datei einfügen.
3. Datenpunkt-IDs und Einstellungen auf die eigene Installation anpassen.
4. Voraussetzungen in der jeweiligen README prüfen, Skript aktivieren und das ioBroker-Log beobachten.

Die hinterlegten Geräte-IDs sind Beispiele aus dieser Installation. Die Skripte laufen in der ioBroker-Skriptumgebung, nicht als eigenständige Node.js-Programme. Für Fensterempfehlung und Waschmaschine ist zusätzlich ein global verfügbarer `Notify`-Service erforderlich.
