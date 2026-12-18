import book from '../audio/cabin.json';
import { inferDriverGender } from './data';
import type { DriverProfile } from './types';

const titles=book.names.filter(n=>n.kind==='title');
const aliases=new Map<string,string>();
for(const n of titles) {
  for(const label of [n.key,n.name,n.article+' '+n.name])
    aliases.set(label.toLowerCase(),n.key);
}
export function titleKey(value:string) {
  return aliases.get(value.toLowerCase()) ?? value;
}
export function genderOf(driver?:DriverProfile) {
  return driver?.gender ?? (driver ? inferDriverGender(driver.firstName,driver.id || driver.name) : 'M');
}
export function titleForm(value:string,driver?:DriverProfile,locale='pt-BR'){
  const key=titleKey(value);
  const entry=titles.find(n=>n.key===key && (n.gender==='any'||n.gender===genderOf(driver)));
  return entry ? locale==='en'?entry.en:entry.article.toUpperCase()+' '+entry.name : value;
}
