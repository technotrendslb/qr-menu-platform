import {mkdir,writeFile} from 'node:fs/promises';
const photos={cover:'photo-1517248135467-4c7edcad34c4',salad:'photo-1512621776951-a57141f2eefd',burger:'photo-1568901346375-23c9450c58cd',pasta:'photo-1473093295043-cdd812d0e601',cake:'photo-1578985545062-69928b1d9587',lemonade:'photo-1513558161293-cdaf765edfd7'};
await mkdir('restaurant-frontend/public/menu-photos',{recursive:true});
for(const [name,id] of Object.entries(photos)){
 const response=await fetch(`https://images.unsplash.com/${id}?auto=format&fit=crop&w=${name==='cover'?1600:900}&q=85&fm=jpg`);
 if(!response.ok||!response.headers.get('content-type')?.startsWith('image/'))throw new Error('Photo download failed: '+name);
 const bytes=Buffer.from(await response.arrayBuffer());if(bytes.length>3*1024*1024)throw new Error('Photo too large');
 await writeFile(`restaurant-frontend/public/menu-photos/${name}.jpg`,bytes);console.log(name+': '+bytes.length+' bytes');
}
