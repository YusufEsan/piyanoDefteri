// MusicXML -> PNG, used to test the image reader round trip
import createVerovioModule from 'verovio/wasm';import {VerovioToolkit} from 'verovio/esm';import {Resvg} from '@resvg/resvg-js';import fs from 'node:fs';
const [,,src,out]=process.argv;const tk=new VerovioToolkit(await createVerovioModule());
tk.setOptions({pageWidth:2100,pageHeight:2970,scale:50,footer:'none',adjustPageHeight:false});
if(!tk.loadData(fs.readFileSync(src,'utf8')))throw Error('load');
console.log('pages',tk.getPageCount());
fs.writeFileSync(out,new Resvg(tk.renderToSVG(1),{background:'white',fitTo:{mode:'width',value:1700}}).render().asPng());
