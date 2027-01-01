# Aktualisierung der Gast-Version

Eine geplante Aufgabe läuft täglich um 7:23 und 19:23 Uhr (Europe/Berlin).

Sie liest nur Daten. In Meta, Shopify und Qonto ändert sie nichts.

## Abrufe

Der Zeitraum ist T-30 bis T-1, der Vergleichszeitraum T-60 bis T-31. T ist heute.

- **Meta (über Higgsfield `meta_ads_read`, `meta_insights`):** `account`, `account_prev`, `campaigns`, `ads` und `daily`.
- **Shopify (ShopifyQL):** `shop_total`, `shop_daily`, `shop_products`, `shop_sessions` und `shop_customers`.
- **Qonto:** `qonto_accounts` (Konten), `qonto_tx` (Hauptkonto) und `paypal_tx` (verknüpftes PayPal-Konto).

## Speichern

Jede Antwort kommt als `{"answer": …}` in das Dokument `snap/<name>`. Danach wird `snap/meta` geschrieben, mit diesen Feldern:

- `updated_at`
- `params`: die Zeiträume
- `missing`: die Namen der Abrufe, die fehlgeschlagen sind

## Datenschutz (Gäste sehen diese Daten)

- Keine IBAN, BIC, Kontonummer, Kartenziffern, Mandatsreferenzen, E-Mail-Adressen oder Logo-URLs.
- `qonto_tx`: Pro Buchung nur Betrag, Währung, Seite, Status, Art, Label, Gegenpartei, Kategorie, anonymisierte Anzahl der Belege, Datum und Saldo.
- `paypal_tx`: Pro Buchung nur Betrag, Währung, Seite, Status, Art, Kategorie und Datum. Die Labels sind Kundennamen und werden nie gespeichert.

## Prüfungen vor dem Schreiben

- Die Ausgaben aus Konto, Kampagnen und Anzeigen müssen zusammenpassen.
- Eine Suche nach IBAN-Mustern, E-Mail-Adressen, Logos und Kundennamen muss leer bleiben.
