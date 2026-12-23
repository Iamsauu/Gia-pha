# Design

Approved on 2026-12-22 from the third mock-up: the tree of the first with the palette of the second.

- **Folk ornaments,** added on 2026-12-22. The light theme lies on giấy dó, bark paper with loose fibres; the dark one on sơn mài, lacquer with flecks of gold. A Đông Sơn drum face (star, chim Lạc, rings) stands faintly behind the tree, the header and the sign-in page. A lotus marks the anniversary card and, on phones, the selected person; hồi văn runs under names and dialog titles. They stay behind the text, never carry meaning, and are left out of the PDF and PNG. Change them in `scripts/draw-motifs.mjs`.
- **Colour carries meaning.** Each generation has its own blue-green shade, from dark (đời 1) to pale (đời 5 and later). Ochre `#f2b632` marks only what is chosen: the selected person, the way to them, focus, and admin mode. Red is only for deleting.
- **Type.** Spectral 600 for people's names and headings, Be Vietnam Pro for everything else. Both have full Vietnamese diacritics and are bundled with the site.
- **Wide screens.** One column per generation, or one row when the tree runs downwards; several branches can be open. Downwards, children without children of their own are listed under their parent to keep the tree narrow. A header row keeps "Đời N" in view, and details stay in a panel on the right. Its edge can be dragged, from 280px until the tree has 360px left.
- **Phones (under 760px).** One person at a time: ancestors above, children below and opening in place, details on their own sheet.
- **Tiles.** A wooden plaque (hoành phi): corners cut inwards and a thin line inside, which turns ochre on the way to the selected person. The name is centred, then the lines chosen in the settings, then the spouse. The bead on the edge opens or closes the branch; closed, it shows how many descendants are hidden. Exports use the same plaque; phones only its corners. The shape is in `src/lib/plaque.js`.
- **Everyone.** One column of blocks under each other: a branch, whose heading stays in view, in it a block for each person of generation 3, in that a row for each of generation 4 with their descendants.
- **Zoom.** Only the tree, from 40% to 200%, on wide screens: buttons, Ctrl or Cmd with the wheel, or a pinch. The headings of the generations keep their size. Phones show the tree as a list and use the zoom of the browser.
- **Shape.** 6px corners on buttons and panels, no shadows on tiles, a thin wave line under the header.
- **Access.** Touch targets of at least 44px, except names in the overview; text contrast of at least 4.5:1 in both themes; every action works with the keyboard.
- **Dark theme.** Same roles, set in `[data-theme="dark"]` in `src/styles.css`.
