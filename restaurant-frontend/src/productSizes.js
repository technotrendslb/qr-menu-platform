export function cartLines(items, cart) {
 const byId=new Map(items.map(item=>[Number(item.id),item]));
 return Object.entries(cart).flatMap(([key,quantity])=>{
  if(!/^\d+(?::\d+)?$/.test(key)||!Number.isInteger(quantity)||quantity<1||quantity>99)return [];
  const [id,sizeId]=key.split(':').map(Number),item=byId.get(id);if(!item||item.is_available===0)return [];
  const sizes=item.sizes||[],size=sizes.find(size=>Number(size.id)===sizeId);
  if(sizes.length&&!size || !sizes.length&&sizeId)return [];
  return [{...item,cartKey:key,size_id:size?Number(size.id):null,size_name:size?.name||'',price:Number(size?.price??item.price),quantity}];
 });
}
export const validCart=(items,cart)=>Object.fromEntries(cartLines(items,cart).map(line=>[line.cartKey,line.quantity]));
export const cartKey=(itemId,sizeId)=>sizeId?`${itemId}:${sizeId}`:String(itemId);
