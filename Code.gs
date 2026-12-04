/**
 * Receives poster requests from the website and writes them to a Google Sheet.
 *
 * SETUP
 * 1. Create a Google Sheet (any name). Open  Extensions > Apps Script.
 * 2. Delete the sample code and paste this whole file. Save.
 * 3. Images are saved in a Drive folder. By default the script uses (or creates) a folder named
 *    DRIVE_FOLDER_NAME in My Drive. To use a folder you already have, open it in Drive and copy the id
 *    from its address (drive.google.com/drive/folders/THIS_PART) into DRIVE_FOLDER_ID.
 * 4. Deploy > New deployment > type "Web app"
 *      Execute as:      Me
 *      Who has access:  Anyone
 *    Click Deploy, allow the permissions, and copy the Web app URL.
 * 5. Paste that URL into REQUEST_ENDPOINT in js/config.js.
 *
 * If you change this code later: Deploy > Manage deployments > edit > New version.
 * Each request becomes one row with a Request ID (1, 2, 3 ...) and Status = "pending". The row has everything
 * addPoster() needs (Billboard ID, Column, Row, Width, Height) plus the contact details and a link to the image.
 * An older sheet without the Request ID column is upgraded automatically (a new column A is added and numbered).
 */

const SHEET_NAME = 'Requests';
const DRIVE_FOLDER_ID = '';                  // optional: id of an existing folder (wins over the name)
const DRIVE_FOLDER_NAME = 'Poster Requests'; // otherwise this folder is found, or created, in My Drive
const MAX_IMAGE_CHARS = 4000000;             // ~3 MB image (base64 text)
const HEADERS = ['Request ID', 'Received', 'Status', 'Billboard ID', 'Column', 'Row', 'Width (cells)', 'Height (cells)',
                 'Title', 'Text', 'Name', 'Email', 'Phone', 'Instagram', 'Facebook', 'TikTok', 'Website', 'Image'];

function doPost(e) {
  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(15000);                          // one request at a time, so IDs never repeat
    const d = JSON.parse(e.postData.contents);

    let imageUrl = '';
    if (d.imageData) {
      if (String(d.imageData).length > MAX_IMAGE_CHARS) throw new Error('Image too large');
      imageUrl = saveImage_(d);
    }

    const sheet = getSheet_();
    const id = nextRequestId_(sheet);
    sheet.appendRow([
      id, new Date(), 'pending',
      text_(d.billboard, 40), num_(d.col), num_(d.row), num_(d.cols), num_(d.rows),
      text_(d.title, 60), text_(d.text, 200),
      text_(d.name, 80), text_(d.email, 120), text_(d.phone, 40),
      text_(d.instagram, 100), text_(d.facebook, 100), text_(d.tiktok, 100), text_(d.website, 200),
      imageUrl
    ]);
    return json_({ ok: true, id: id });
  } catch (err) {
    return json_({ ok: false, error: String(err) });
  } finally {
    try { lock.releaseLock(); } catch (e2) { /* lock was never taken */ }
  }
}

function doGet() { return json_({ ok: true, info: 'Poster request endpoint' }); }

function getSheet_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sheet = ss.getSheetByName(SHEET_NAME);
  if (!sheet) {
    sheet = ss.insertSheet(SHEET_NAME);
    sheet.appendRow(HEADERS);
    sheet.setFrozenRows(1);
  } else if (sheet.getLastRow() === 0) {
    sheet.appendRow(HEADERS);
    sheet.setFrozenRows(1);
  } else if (sheet.getRange(1, 1).getValue() !== HEADERS[0]) {
    // older sheet without the Request ID column: add it as column A and number the old rows
    sheet.insertColumnBefore(1);
    sheet.getRange(1, 1).setValue(HEADERS[0]);
    const n = sheet.getLastRow() - 1;
    if (n > 0) sheet.getRange(2, 1, n, 1).setValues(Array.from({ length: n }, (_, i) => [i + 1]));
  }
  return sheet;
}

/* the next Request ID = the biggest number in column A + 1 */
function nextRequestId_(sheet) {
  const lastRow = sheet.getLastRow();
  let max = 0;
  if (lastRow > 1) {
    const ids = sheet.getRange(2, 1, lastRow - 1, 1).getValues();   // column A, skipping the header
    for (let i = 0; i < ids.length; i++) {
      const n = Number(ids[i][0]);
      if (n > max) max = n;
    }
  }
  return max + 1;
}

function saveImage_(d) {
  const bytes = Utilities.base64Decode(d.imageData);
  const name = Utilities.formatDate(new Date(), 'UTC', 'yyyyMMdd-HHmmss') + '-' + text_(d.imageName || 'poster.jpg', 60).replace(/[^\w.\-]/g, '_');
  const blob = Utilities.newBlob(bytes, d.imageMime || 'image/jpeg', name);
  const file = getFolder_().createFile(blob);
  try { file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW); } catch (e) { /* sharing may be restricted */ }
  return file.getUrl();
}

/* the folder the images go in */
function getFolder_() {
  if (DRIVE_FOLDER_ID) {
    try { return DriveApp.getFolderById(DRIVE_FOLDER_ID); } catch (e) { /* wrong id: fall back to the named folder */ }
  }
  const found = DriveApp.getFoldersByName(DRIVE_FOLDER_NAME);
  return found.hasNext() ? found.next() : DriveApp.createFolder(DRIVE_FOLDER_NAME);
}

/* cut long text, and stop values like =SUM(...) from running as formulas */
function text_(v, max) {
  let s = String(v == null ? '' : v).trim().slice(0, max);
  if (/^[=+\-@]/.test(s)) s = "'" + s;
  return s;
}
function num_(v) { const n = parseInt(v, 10); return isNaN(n) ? '' : n; }
function json_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
