/* Constants and content data (no logic) */
export const DEBUG_SHADOW_HELPER = false;   // shows the sunlight shadow area
export const PLAYER_SIZE = 2;

export const colors = {
    base: 0xFFFDF8,
    road: 0x8C8A88,
    grass: 0x819B42,
    wood: 0x854d0e,
    leaf1: 0x0e7040,
    leaf2: 0x1e8a5c,
    metal: 0xA6A6A6,
    boardBG : 0xcccccc
};

export const treePositions = [
    { x: -80, z: -80, type: 1 },
    { x: -80, z: 80, type: 2 },
    { x:  80, z: 80, type: 3 },
    { x:  80, z: -80, type: 1 }
];

export const lampPositions = [
    { x: -143, z: -60 },
    { x: -143, z: 0 },
    { x: -143, z: 60 }
];

/* ---------------- Road ---------------- */
export const ROAD = { x: 350, z: 0, length: 900, width: 40 };

/* ---------------- Billboards ----------------
   Every billboard has a unique id. Posters and requests use this id.
   To add another billboard, add a line here (x, z = position in the world). */
export const BILLBOARDS = [
    { id: 'billboard-01', x: 0,   z: -25 },
    { id: 'billboard-02', x: 350, z: -25 },
    { id: 'billboard-03', x: 700, z: -25 }
];

/* Size shared by all billboards (world units) */
export const BOARD = {
    width: 240, height: 120,
    legHeight: 10, legRadius: 3, legSpace: 120
};

/* Each billboard gets an info sign at this offset from the billboard's position */
export const KIOSK_OFFSET = { x: -(BOARD.width/2+15), z: 0 };

/* ---------------- Grid ----------------
   Billboards are divided into square cells of GRID_SIZE world units.
   Posters are placed and sized in cells.
   (board is 100 x 50 units: 5 -> 20 x 10 cells, 10 -> 10 x 5 cells, 2.5 -> 40 x 20 cells) */
export const GRID_SIZE = 2;
export const GRID_COLS = Math.max(1, Math.floor(BOARD.width / GRID_SIZE));
export const GRID_ROWS = Math.max(1, Math.floor(BOARD.height / GRID_SIZE));

/* ---------------- Posters ---------------- */
export const POSTER_DEPTH = 1;
export const LAYER_STEP = 0.02;                 // later posters sit slightly in front
export const POSTER_BORDER_COLOR = 0x14261c;    // thin outline around every poster

/* ---------------- Pricing ----------------
   total = PRICE_PER_CELL_DAY x cells (width x height) x days */
export const PRICE_PER_CELL_DAY = 10;   // charge for one cell for one day
export const MIN_DAYS = 1;
export const MAX_DAYS = 365;
export const CURRENCY = 'IDR';
export const LOCALE = 'id-ID';            // how numbers are written: Rp 15.000

/* ---------------- Poster requests and Analytics ----------------
   Requests and Clicks are sent to a Google Sheet through a Google Apps Script web app.
   Setup steps are in google-apps-script/Code.gs. Paste the web app URL here:*/
export const REQUEST_ENDPOINT = 'https://script.google.com/macros/s/AKfycbzE-Q2SO0W-U2sC2zB82etoFNFbBKbOv6d9DZj_Xbx5LxLy4w557B4qf_Wo5GYVb0FpLw/exec';
export const ANALYTICS_ENDPOINT = 'https://script.google.com/macros/s/AKfycbw24bbMMFBYSX3KIkvGeDIsbhADxMthk-Qi5K2UCCG36_gJhr7T58DBaKBA509KvosC/exec';
export const POSTERS_ENDPOINT = ANALYTICS_ENDPOINT;

/* ---------------- Contact buttons ---------------- */
export const DEFAULT_COUNTRY_CODE = '62';       // a phone number starting with 0 gets this code (62 = Indonesia)
export const SHOW_WHATSAPP_BUTTON = true;       // a WhatsApp button next to Call

/* How far the picture is moved up in the front view, so the player stands lower on the screen.
   0 = player in the centre, 0.2 = 20% of the screen height lower. The isometric view is not affected. */
export const FRONT_VIEW_SHIFT = 0.3;

/* ---------------- Start date ---------------- */
export const START_MIN_DAYS_AHEAD = 1;      // earliest start = today + this many days (1 = tomorrow, because requests are reviewed first; 0 = today)
export const START_MAX_DAYS_AHEAD = 180;    // latest start