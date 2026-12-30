# How to mark offices as sold or on hold

The website can read availability **live from a Google Sheet**. You change a cell, and within about a minute
the office changes colour on the website for everyone (an open page updates by itself).

## One-time setup (5 minutes)

1. Open **Google Drive** → **New → File upload** → choose `sheet/Elite-The-Vision-Availability.xlsx`.
2. Open the uploaded file and click **File → Save as Google Sheets**. Work in this new Google Sheet from now on.
3. Click **Share** (top right) → under *General access* choose **Anyone with the link** → role **Viewer** → **Copy link**.
4. Send that link to your developer, *or* put it in yourself: on GitHub open `sheet.config.json`, click the ✏️ pencil,
   paste the link between the quotes after `"sheetUrl":`, and click **Commit changes**.
   The site redeploys in about a minute and shows a green **Live availability** dot on each floor.

## Every day

* Go to the **Units** tab and pick **Available**, **On hold** or **Sold** in the *Status* column for that unit.
* *(Optional)* Type a price in the *Price* column exactly as buyers should see it, e.g. `₹ 68 Lakh`.
  Leave it empty to show **Price on request**.
* The **Summary** tab counts available / on hold / sold offices and showrooms for you.

On the website: Available = gold outline, On hold = amber, Sold = muted red (still viewable).

## Please

* Don't rename the columns, delete the header row, or change the unit numbers.
* Keep buyer names, phone numbers and private notes in a **different** file: anyone with the link can open this sheet.
* Showrooms 301–306 and offices 301–310 share numbers on the 3rd floor; the *Type* column keeps them apart.
* Words the site understands in *Status*: Available / Unsold, On hold / Reserved, Sold / Booked.

## If the sheet is not connected

The site falls back to **`public/data/offices.json`**: on GitHub open it, click ✏️, search for the office
(e.g. `"id": "905"`), change `"status":` to `"available"`, `"hold"` or `"booked"` (shown as Sold), and commit.
When a Google Sheet is connected, the sheet wins.
