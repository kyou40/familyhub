// GitHub Pages serves 404.html for unknown paths; copying index.html lets
// client-side routes such as /familyhub/join/ABCD2345 load the app.
import { copyFileSync } from 'node:fs';
copyFileSync('dist/index.html', 'dist/404.html');
console.log('copied dist/index.html to dist/404.html');
