# ⚡ EcoFlow PowerStream-Manager

[powerstream-manager.js](powerstream-manager.js) regelt die EcoFlow-Ausgangsleistung anhand der gemessenen Netzleistung. Ziel ist, den Netzbezug und die Einspeisung zu verringern; eine exakte Nulleinspeisung wird durch die zeitlich abgetastete Regelung nicht garantiert.

## Regelung

Alle **30 Sekunden** liest das Skript Netz- und Solarleistung und passt `permanentWatts` an:

1. Die letzten bis zu fünf Netzleistungswerte bilden einen gleitenden Mittelwert.
2. Der Regelwert setzt sich aus **70 % Mittelwert** und **30 % aktuellem Messwert** zusammen.
3. Innerhalb eines Totbands von **±10 W** erfolgt keine Änderung (im Code: Betrag kleiner als 10 W).
4. Bei Netzbezug steigt die Ausgabe mit Faktor **0,5**, bei Einspeisung sinkt sie mit Faktor **1,2**.
5. Jede Änderung ist auf **100 W je Zyklus** begrenzt; die Ausgabe wird anschließend auf den zulässigen Bereich begrenzt.

Die obere Grenze liegt standardmäßig bei **300 W**. Ist die Solarleistung sowohl größer als 20 W als auch größer als `maxPowerFromBattery`, steigt diese Grenze auf **Solarleistung + 300 W**. Es handelt sich um eine rechnerische Ausgangsbegrenzung; der tatsächliche Batteriefluss wird nicht gemessen.

## Voraussetzungen & Einrichtung

- ioBroker mit JavaScript-Adapter und eingerichteter `ecoflow-mqtt`-Anbindung.
- Ein beschreibbarer EcoFlow-Datenpunkt für `permanentWatts`.
- Netzleistungsmessung in Watt: **positiv = Bezug**, **negativ = Einspeisung**.
- Solarleistungsmessung in Watt. Beide Messwerte müssen als Zahlen vorliegen.

1. [powerstream-manager.js](powerstream-manager.js) in ein neues ioBroker-JavaScript-Skript kopieren.
2. `ecoflowTarget`, `netPower` und `solarPower` auf die eigenen Datenpunkte setzen.
3. Leistungsgrenzen passend zur Anlage wählen, Skript aktivieren und die Reglerwerte im Log beobachten.

## Einstellungen

| Konstante | Standard | Bedeutung |
| --- | --- | --- |
| `maxPowerFromBattery` | `300` | Basis der dynamischen Ausgangsgrenze in Watt |
| `intervalSec` | `30` | Sekunden-Schritt des Cron-Ausdrucks |
| `smoothingWindow` | `5` | Anzahl der Messwerte im gleitenden Mittelwert |
| `maxStep` | `100` | Maximale Änderung je Regelschritt in Watt vor abschließender Begrenzung |
| `gainNormal` | `0.5` | Regelfaktor bei Netzbezug |
| `gainFastDown` | `1.2` | Regelfaktor bei Einspeisung |
| `deadband` | `10` | Totband in Watt |

`intervalSec` wird im Sekundenfeld eines Cron-Ausdrucks verwendet. Für gleichmäßige Abstände eignen sich Teiler von 60 wie 10, 15 oder 30.

## Betriebsverhalten

Der interne Ausgangswert beginnt nach jedem Skriptstart bei `0`; der bestehende Gerätesollwert wird nicht eingelesen. Die erste Regelung erfolgt beim nächsten Cron-Termin. Es gibt keinen separaten Aktivierungsschalter, keine Prüfung des Messwertalters und keine feste zusätzliche Obergrenze für das konkrete Wechselrichtermodell. Beim Stoppen des Skripts wird kein neuer Sollwert geschrieben.
