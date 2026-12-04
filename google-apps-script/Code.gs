/**
 * Receives poster requests from the website and writes them to a Google Sheet.
 *
 * SETUP
 * 1. Create a Google Sheet (any name). Open  Extensions > Apps Script.
 * 2. Delete the sample code and paste this whole file. Save.
 * 3. (Optional) Put a Drive folder id in DRIVE_FOLDER_ID to keep the images in one folder.
 * 4. Deploy > New deployment > type "Web app"
 *      Execute as:      Me
 *      Who has access:  Anyone
 *    Click Deploy, allow the permissions, and copy the Web app URL.
 * 5. Paste that URL into REQUEST_ENDPOINT in js/config.js.
 *
 * If you change this code later: Deploy > Manage deployments > edit > New version.
 * Each request becomes one row with Status = "pending". The row has everything addPoster() needs
 * (Billboard ID, Column, Row, Width, Height) plus the contact details and a link to the image.
 */

const SHEET_NAME = 'Requests';
const DRIVE_FOLDER_ID = '';                  // optional
const MAX_IMAGE_CHARS = 4000000;             // ~3 MB image (base64 text)
const HEADERS = ['Received', 'Status', 'Billboard ID', 'Column', 'Row', 'Width (cells)', 'Height (cells)',
                 'Title', 'Text', 'Name', 'Email', 'Phone', 'Instagram', 'Facebook', 'TikTok', 'Website', 'Image'];

function doPost(e) {
  try {
    const d = JSON.parse(e.postData.contents);

    let imageUrl = '';
    if (d.imageData) {
      if (String(d.imageData).length > MAX_IMAGE_CHARS) throw new Error('Image too large');
      imageUrl = saveImage_(d);
    }

    getSheet_().appendRow([
      new Date(), 'pending',
      text_(d.billboard, 40), num_(d.col), num_(d.row), num_(d.cols), num_(d.rows),
      text_(d.title, 60), text_(d.text, 200),
      text_(d.name, 80), text_(d.email, 120), text_(d.phone, 40),
      text_(d.instagram, 100), text_(d.facebook, 100), text_(d.tiktok, 100), text_(d.website, 200),
      imageUrl
    ]);
    return json_({ ok: true });
  } catch (err) {
    return json_({ ok: false, error: String(err) });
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
  }
  return sheet;
}

function saveImage_(d) {
  const bytes = Utilities.base64Decode(d.imageData);
  const name = Utilities.formatDate(new Date(), 'UTC', 'yyyyMMdd-HHmmss') + '-' + text_(d.imageName || 'poster.jpg', 60).replace(/[^\w.\-]/g, '_');
  const blob = Utilities.newBlob(bytes, d.imageMime || 'image/jpeg', name);
  const file = (DRIVE_FOLDER_ID ? DriveApp.getFolderById(DRIVE_FOLDER_ID) : DriveApp.getRootFolder()).createFile(blob);
  try { file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW); } catch (e) { /* sharing may be restricted */ }
  return file.getUrl();
}

/* cut long text, and stop values like =SUM(...) from running as formulas */
function text_(v, max) {
  let s = String(v == null ? '' : v).trim().slice(0, max);
  if (/^[=+\-@]/.test(s)) s = "'" + s;
  return s;
}
function num_(v) { const n = parseInt(v, 10); return isNaN(n) ? '' : n; }
function json_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
