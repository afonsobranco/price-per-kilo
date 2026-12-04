# Price per Kilo

**Live:** https://afonsobranco.github.io/price-per-kilo/

A fast supermarket price comparison for one hand in the aisle. Type the price and size of two to six packs and see straight away which one is cheaper per kg, litre or unit, including shelf deals.

- **Products:** 2 by default, up to 6. Optional name, price and quantity in g, kg, ml, cl, l or units. Packs as N × size (6 × 33 cl, 4 × 125 g).
- **Deals per product** (with the Portuguese shelf wording): % off (*Desconto %*), € off (*Desconto €*), buy X pay Y (*Leve X pague Y*), 2nd unit −N% (*2.ª unidade a −N%*), N for X € (*N por X €*) and card credit % (*Desconto em cartão*), with a switch for whether the card credit counts as a discount.
- **Live results:** everything is normalised to €/kg, €/l or €/unit. The cheapest product is marked with a badge and text (not only colour), with how much cheaper it is in %, the money saved for the same quantity, and for multibuy deals how many you need to buy to get that price. Units that can't be compared (kg vs l) get a clear message.
- **Break-even:** "B would need to cost X € to match A", worked out with B's own deal.
- **Fast input:** big decimal keypads, comma or dot decimals, Enter jumps to the next field, no submit button. The comparison survives a reload; "New comparison" starts over (with undo).
- **Saved results:** a short history like "Olive oil: Brand A wins, 7,98 €/l" with the date. Open one again or delete it.
- Installable PWA that works fully offline; light and dark mode (follows the system, with a toggle); made for phones first.

Data lives in `localStorage` under keys prefixed `price-per-kilo-` (the origin is shared with other tools on afonsobranco.github.io).

## Files

| File | What it does |
|------|--------------|
| `index.html` | Markup and styles |
| `core.js` | Parsing, unit maths, deals, comparison, break-even and formatting (no DOM) |
| `app.js` | UI and storage |
| `sw.js`, `manifest.webmanifest`, `icons/` | PWA |
| `test/core.test.mjs` | Tests for `core.js`: run `node test/core.test.mjs` |

No dependencies and no build step. To run it locally, serve the folder with any static server and open it.
