// The page's letters, inlined in its style sheet (SIL Open Font License; the licence texts stand beside the files in
// content/fonts/): Pixelify Sans for the menus, and Source Sans 3 for the split HUD (task HC, D73), a Latin subset with all
// weights. `size-adjust` is part of the approved look. A page that does not use a face never decodes it.
import fs from 'node:fs';

const data = (file) => fs.readFileSync(`content/fonts/${file}`).toString('base64');
export const hudFontCss = () => `@font-face{font-family:'HUD Sans';src:url(data:font/woff2;base64,${data('SourceSans3-latin.woff2')}) format('woff2');font-weight:200 900;size-adjust:109%;font-display:swap}\n`;
export const menuFontCss = () => `@font-face{font-family:'Pixelify Sans';src:url(data:font/woff;base64,${data('PixelifySans.woff')}) format('woff');font-weight:400 700;font-display:block}\n`;
