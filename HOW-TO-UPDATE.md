# How to mark offices as sold or on hold

The website can read availability **live from a Google Sheet**. You change a cell, and within about a minute
the office changes colour on the website for everyone (an open page updates by itself).

## The sheet

**[Elite The Vision – Availability](https://docs.google.com/spreadsheets/d/1c0r9eCPXtXHr4JVd4bWsyfUH1FQLB2CDVW7yuSksr9c/edit)**
in the owner's Google Drive, already connected to the website (`sheet.config.js`).

## Every day

* Find the unit and type **Available**, **On hold** or **Sold** in its *Status* column (column E).
* *(Optional)* Type a price in the *Price* column exactly as buyers should see it, e.g. `₹ 68 Lakh`.
  Leave it empty to show **Price on request**.
* The summary on the right (columns H–J) counts available / on hold / sold offices and showrooms.

On the website: Available = gold outline, On hold = amber, Sold = muted red (still viewable).
The change shows within about a minute; an open page updates by itself.

## Please

* Don't rename the columns, delete the header row, or change the unit numbers.
* Keep buyer names, phone numbers and private notes in a **different** file: anyone with the link can open this sheet.
* Showrooms 301–306 and offices 301–310 share numbers on the 3rd floor; the *Type* column keeps them apart.
* Words the site understands in *Status*: Available / Unsold, On hold / Reserved, Sold / Booked.

## If the sheet is not connected

The site falls back to **`public/data/offices.json`**: on GitHub open it, click ✏️, search for the office
(e.g. `"id": "905"`), change `"status":` to `"available"`, `"hold"` or `"booked"` (shown as Sold), and commit.
When a Google Sheet is connected, the sheet wins.
