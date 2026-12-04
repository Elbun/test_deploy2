/* ===================== YOUR POSTERS ===================== */
import { addPoster, loadMaster, getMasterList  } from './posters.js';

// export async function loadMyPosters() {
//     await loadMaster();

//     addPoster({ id: 'P0001' });
//     addPoster({ id: 'P0002' });

//     addPoster({ id: 'P0003', requestId: 8, 
//                 billboard: 'billboard-02', title: 'Cafe', text: 'Fresh coffee, open daily.',
//                 image: 'assets/images/BG.png', col: 1, row: 1, cols: 15, rows: 12 });

// }

const LOCAL_IMAGES = {
    // P003: 'assets/images/20261127-082624-ad3.jpg'
};

export async function loadMyPosters() {
    await loadMaster();

    // one addPoster for every active row of the Posters tab
    const rows = getMasterList();
    const added = rows.map(row =>
        addPoster({ id: row.poster_id, ...(LOCAL_IMAGES[row.poster_id] && { image: LOCAL_IMAGES[row.poster_id] }) })
    ).filter(Boolean);
    console.info(`Posters added: ${added.length} of ${rows.length}`);
}