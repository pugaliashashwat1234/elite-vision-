#!/usr/bin/env python3
"""Builds sheet/Elite-The-Vision-Availability.xlsx: the availability sheet to upload to Google Sheets.
One row per unit (194 offices + 24 showrooms) with a Status drop-down (Available / On hold / Sold)."""
import json, os
from openpyxl import Workbook
from openpyxl.styles import Alignment, Font, PatternFill, Border, Side
from openpyxl.worksheet.datavalidation import DataValidation
from openpyxl.formatting.rule import FormulaRule

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
d = json.load(open(os.path.join(ROOT, 'public', 'data', 'offices.json')))
LABEL = {'available': 'Available', 'hold': 'On hold', 'booked': 'Sold'}
FLOOR = lambda f: 'G' if f == 0 else str(f)

wb = Workbook()
ws = wb.active
ws.title = 'Units'
head = ['Type', 'Unit', 'Floor', 'Size (sq ft)', 'Dimensions', 'Status', 'Price']
ws.append(head)
rows = [('Showroom', s['id'], FLOOR(s['floor']), s['sqft'], s['dims'], LABEL[s['status']], '') for s in sorted(d['showrooms'], key=lambda s: (s['floor'], s['id']))]
rows += [('Office', o['id'], str(o['floor']), o['sqft'], o['dims'], LABEL[o['status']], o.get('price') or '') for o in sorted(d['offices'], key=lambda o: (o['floor'], int(o['id'])))]
for r in rows:
    ws.append(list(r))
n = len(rows) + 1

navy, gold = '0D1117', 'D8B04A'
for c in ws[1]:
    c.font = Font(bold=True, color='FFFFFF')
    c.fill = PatternFill('solid', fgColor=navy)
    c.alignment = Alignment(horizontal='center', vertical='center')
ws.row_dimensions[1].height = 24
thin = Side(style='thin', color='DDDDDD')
for row in ws.iter_rows(min_row=2, max_row=n):
    for c in row:
        c.border = Border(bottom=thin)
        c.alignment = Alignment(horizontal='left' if c.column in (1, 5, 7) else 'center')
    row[1].number_format = '@'   # keep "01" as text
    row[2].number_format = '@'
for col, w in zip('ABCDEFG', (11, 8, 7, 12, 20, 13, 16)):
    ws.column_dimensions[col].width = w
ws.freeze_panes = 'A2'
ws.auto_filter.ref = f'A1:G{n}'

dv = DataValidation(type='list', formula1='"Available,On hold,Sold"', allow_blank=False, showDropDown=False,
                    errorTitle='Status', error='Choose Available, On hold or Sold.', showErrorMessage=True)
ws.add_data_validation(dv)
dv.add(f'F2:F{n}')
for word, fill, font in (('Sold', 'F4CCCC', '990000'), ('On hold', 'FCE5CD', 'B45F06'), ('Available', 'D9EAD3', '274E13')):
    ws.conditional_formatting.add(f'F2:F{n}', FormulaRule(formula=[f'$F2="{word}"'], fill=PatternFill('solid', fgColor=fill), font=Font(color=font, bold=True)))

# summary
sm = wb.create_sheet('Summary')
sm.append(['', 'Offices', 'Showrooms', 'Total'])
for word in ('Available', 'On hold', 'Sold'):
    r = sm.max_row + 1
    sm.append([word, f'=COUNTIFS(Units!A:A,"Office",Units!F:F,"{word}")', f'=COUNTIFS(Units!A:A,"Showroom",Units!F:F,"{word}")', f'=B{r}+C{r}'])
r = sm.max_row + 1
sm.append(['All units', f'=SUM(B2:B{r-1})', f'=SUM(C2:C{r-1})', f'=B{r}+C{r}'])
for c in sm[1]:
    c.font = Font(bold=True, color='FFFFFF'); c.fill = PatternFill('solid', fgColor=navy)
for c in sm['A']:
    c.font = Font(bold=True)
sm.column_dimensions['A'].width = 14
for col in 'BCD':
    sm.column_dimensions[col].width = 12

# how-to
hw = wb.create_sheet('How to use')
lines = [
    'Elite The Vision · availability sheet for the website',
    '',
    'Change a unit: go to the Units tab and pick Available, On hold or Sold in its Status column.',
    'The website (https://elite-vision-livid.vercel.app) shows the change within about a minute. Nothing else to do.',
    'Price (optional): type it as you want buyers to see it, e.g. ₹ 68 Lakh. Leave empty for "Price on request".',
    '',
    'Please do not rename the columns, delete the header row, or change unit numbers.',
    'Anyone with the link can open this sheet, so keep buyer names and private notes in a different file.',
    'Showroom 301–306 and Office 301–310 share numbers on the 3rd floor; the Type column keeps them apart.',
]
for t in lines:
    hw.append([t])
hw['A1'].font = Font(bold=True, size=14)
hw.column_dimensions['A'].width = 110

out = os.path.join(ROOT, 'sheet', 'Elite-The-Vision-Availability.xlsx')
wb.save(out)
print(out, len(rows), 'units')
