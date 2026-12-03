# How to mark offices as sold or on hold

Everything about availability lives in one file: **`public/data/offices.json`**.
Each office sits on its own line, like this:

```
{"id": "905", "floor": 9, "slot": 5, "status": "available", "price": null, ... "polygon": [[...]]},
```

(The lines are long because they also hold the office outline for the floor plan. You only ever touch the start.)

## To change an office

1. Open `public/data/offices.json` (on GitHub: open the file and click the ✏️ pencil icon).
2. Press **Ctrl+F** (Cmd+F on Mac) and search for the office number in quotes, for example `"id": "905"`.
3. On that line, change the word after `"status":` to one of these:
   * `"available"` – shown with a gold outline
   * `"hold"` – shown in amber (On hold)
   * `"booked"` – shown in muted red (still viewable)
4. *(Optional)* To show a price, replace `null` after `"price":` with text in quotes,
   e.g. `"price": "₹ 85 Lakh"`. Leave it as `null` to show **Price on request**.
5. Save (on GitHub: click **Commit changes**). The live site updates by itself within a minute or two.

## Showrooms

They are at the bottom of the same file, under `"showrooms"`, and work the same way. Ground-floor showrooms are `01`–`06`.

## Please don't

* Change anything other than `status` and `price`. The other values come from the brochure plans.
* Delete the quotes `" "` or the commas `,` at the ends of the lines. If the site stops loading after an edit,
  a missing comma or quote is almost always the reason: undo the last change.
